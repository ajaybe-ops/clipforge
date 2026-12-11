"""STAGE 2 — local transcription with word-level timestamps.

Two free backends are supported:

* faster-whisper (default in Docker) — best quality, needs the ctranslate2 wheel.
* Vosk (default for the Docker-free Windows path) — a small offline model with
  word timestamps and no compiled CUDA stack.

`TRANSCRIBE_BACKEND=auto` picks faster-whisper when it imports, otherwise Vosk
when a model is present, and explains how to fix it when neither works.
"""

from __future__ import annotations

import json
import re
import wave
from pathlib import Path
from threading import Lock

from ..config import settings
from ..ffmpeg_utils import extract_audio
from ..logging import get_logger
from ..providers import get_diarizer
from ..schemas import MediaInfo, Segment, Transcript, Word

log = get_logger(__name__)

_MODEL_CACHE: dict[tuple[str, str, str], object] = {}
_VOSK_CACHE: dict[str, object] = {}
_MODEL_LOCK = Lock()

DEMO_SCRIPT = (
    "Stop posting clips without a hook. Nobody tells you this, but the first three seconds "
    "decide everything. I wasted two years and forty thousand dollars learning the hard way. "
    "Here is the crazy part: the fix is embarrassingly simple. You need one specific promise, "
    "one open loop, and a payoff that lands before second thirty. Most creators do the opposite. "
    "They introduce themselves, they thank the guest, they warm up. Your viewer does not care. "
    "They are one swipe away from a thousand better videos. So cut the warmup. Start on the "
    "argument. Start on the mistake. Start on the number that sounds impossible. Then earn the "
    "next thirty seconds by making a promise you actually keep. That is the whole game. "
    "Save this clip and test it on your next upload."
)


def transcribe(
    media: MediaInfo,
    workdir: str | Path,
    progress=None,
    mock: bool = False,
    language: str | None = None,
) -> Transcript:
    workdir = Path(workdir)
    workdir.mkdir(parents=True, exist_ok=True)

    if mock:
        _emit(progress, 0.15, "Using scripted demo transcript (mock mode)")
        transcript = mock_transcript(media)
        return _finish(transcript, media, workdir, progress, diarize=False)

    backend = _resolve_backend()
    _emit(progress, 0.05, "Extracting 16 kHz mono audio")
    wav = extract_audio(media.path, workdir / "audio.wav")

    if backend == "vosk":
        return _transcribe_vosk(media, wav, workdir, progress, language)
    return _transcribe_whisper(media, wav, workdir, progress, language)


def _resolve_backend() -> str:
    requested = settings.transcribe_backend.strip().lower()
    if requested in ("whisper", "faster-whisper", "faster_whisper"):
        return "whisper"
    if requested == "vosk":
        return "vosk"
    if requested in ("mock", "none"):
        return "mock"
    try:
        import faster_whisper  # noqa: F401  # type: ignore

        return "whisper"
    except Exception:
        pass
    if _vosk_model_path() is not None:
        return "vosk"
    raise RuntimeError(
        "No speech-to-text backend is available. Install faster-whisper, or "
        "download a Vosk model and set VOSK_MODEL_PATH "
        "(https://alphacephei.com/vosk/models)."
    )


def _vosk_model_path() -> Path | None:
    candidates: list[Path] = []
    if settings.vosk_model_path:
        candidates.append(Path(settings.vosk_model_path))
    candidates.extend(
        [
            Path(".dev/models/vosk-model-small-en-us-0.15"),
            Path("../../.dev/models/vosk-model-small-en-us-0.15"),
            Path("models/vosk-model-small-en-us-0.15"),
        ]
    )
    for candidate in candidates:
        path = candidate if candidate.is_absolute() else (Path.cwd() / candidate).resolve()
        if (path / "am").exists() or (path / "conf").exists() or (path / "graph").exists():
            return path
    return None


def _transcribe_whisper(
    media: MediaInfo,
    wav: Path,
    workdir: Path,
    progress,
    language: str | None,
) -> Transcript:
    try:
        from faster_whisper import WhisperModel  # type: ignore
    except Exception as exc:
        raise RuntimeError(
            "faster-whisper is not importable on this machine. Set "
            "TRANSCRIBE_BACKEND=vosk with a downloaded model for the Docker-free path."
        ) from exc

    device, compute_type = settings.whisper_runtime()
    model_key = (settings.whisper_model, device, compute_type)
    with _MODEL_LOCK:
        model = _MODEL_CACHE.get(model_key)
        if model is None:
            _emit(progress, 0.1, f"Loading faster-whisper {settings.whisper_model} on {device}")
            model = WhisperModel(
                settings.whisper_model,
                device=device,
                compute_type=compute_type,
                download_root=None,
                cpu_threads=0,
            )
            _MODEL_CACHE[model_key] = model

    _emit(progress, 0.2, f"Transcribing with {settings.whisper_model} ({device})")
    segments_iter, info = model.transcribe(
        str(wav),
        language=language or settings.whisper_language or None,
        task="transcribe",
        beam_size=settings.whisper_beam_size,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 450},
        condition_on_previous_text=False,
    )

    segments: list[Segment] = []
    words: list[Word] = []
    full_text: list[str] = []
    total = float(getattr(info, "duration", 0) or media.duration or 0)
    for segment in segments_iter:
        seg_words = [
            Word(
                word=word.word.strip(),
                start=float(word.start),
                end=float(word.end),
                speaker=getattr(word, "speaker", None),
            )
            for word in (segment.words or [])
            if word.word and word.word.strip()
        ]
        segment_model = Segment(
            text=segment.text.strip(),
            start=float(segment.start),
            end=float(segment.end),
            words=seg_words,
        )
        segments.append(segment_model)
        words.extend(seg_words)
        full_text.append(segment.text.strip())
        if progress and total:
            progress(0.2 + 0.7 * min(1.0, float(segment.end) / total), "Transcribing")

    transcript = Transcript(
        language=getattr(info, "language", None) or language or settings.whisper_language or "en",
        duration=total or media.duration,
        model=f"faster-whisper/{settings.whisper_model}",
        text=" ".join(full_text).strip(),
        segments=segments,
        words=words,
        speakers=[],
        mock=False,
    )
    return _finish(transcript, media, workdir, progress, diarize=True, audio_path=wav)


def _transcribe_vosk(
    media: MediaInfo,
    wav: Path,
    workdir: Path,
    progress,
    language: str | None,
) -> Transcript:
    """Vosk small models are ~40 MB, CPU-only, and return word timestamps."""
    try:
        from vosk import KaldiRecognizer, Model  # type: ignore
    except Exception as exc:
        raise RuntimeError("vosk is not installed. Run `pip install vosk`.") from exc

    model_path = _vosk_model_path()
    if model_path is None:
        raise RuntimeError(
            "VOSK_MODEL_PATH points at no model. Download "
            "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip "
            "and extract it under .dev/models."
        )

    with _MODEL_LOCK:
        model = _VOSK_CACHE.get(str(model_path))
        if model is None:
            _emit(progress, 0.1, f"Loading Vosk model {model_path.name}")
            model = Model(str(model_path))
            _VOSK_CACHE[str(model_path)] = model

    _emit(progress, 0.2, "Transcribing with Vosk (offline, CPU)")
    recognizer = KaldiRecognizer(model, 16000)
    recognizer.SetWords(True)

    with wave.open(str(wav), "rb") as handle:
        total_frames = max(1, handle.getnframes())
        read_frames = 0
        while True:
            data = handle.readframes(4000)
            if not data:
                break
            if recognizer.AcceptWaveform(data):
                read_frames += 4000
                if progress:
                    progress(0.2 + 0.7 * min(1.0, read_frames / total_frames), "Transcribing")
        final = json.loads(recognizer.FinalResult())

    raw_words = final.get("result", [])
    if not raw_words:
        raise RuntimeError(
            "Vosk could not hear any speech. Check that the video has clear audio, "
            "or use a larger Vosk model."
        )

    words = [
        Word(
            word=str(item.get("word", "")).strip(),
            start=float(item.get("start", 0)),
            end=float(item.get("end", item.get("start", 0))),
        )
        for item in raw_words
        if str(item.get("word", "")).strip()
    ]
    segments = _segments_from_words(words)
    transcript = Transcript(
        language=language or "en",
        duration=media.duration or (words[-1].end if words else 0),
        model=f"vosk/{model_path.name}",
        text=str(final.get("text", "")).strip(),
        segments=segments,
        words=words,
        speakers=[],
        mock=False,
    )
    return _finish(transcript, media, workdir, progress, diarize=False, audio_path=wav)


def _segments_from_words(words: list[Word], max_words: int = 14) -> list[Segment]:
    """Group Vosk words into readable cues on pauses and sentence-ish breaks."""
    segments: list[Segment] = []
    current: list[Word] = []
    for word in words:
        if current:
            gap = word.start - current[-1].end
            if gap > 0.7 or len(current) >= max_words:
                segments.append(_segment(current))
                current = []
        current.append(word)
    if current:
        segments.append(_segment(current))
    return segments


def _segment(words: list[Word]) -> Segment:
    return Segment(
        text=" ".join(word.word for word in words),
        start=words[0].start,
        end=words[-1].end,
        words=list(words),
    )


def _finish(
    transcript: Transcript,
    media: MediaInfo,
    workdir: Path,
    progress,
    diarize: bool,
    audio_path: Path | None = None,
) -> Transcript:
    if diarize and settings.diarization_backend != "noop":
        try:
            _emit(progress, 0.92, "Assigning speakers")
            diarizer = get_diarizer()
            transcript = diarizer.assign(transcript, audio_path or Path(media.path))
        except Exception as exc:
            log.warning("Diarization failed (%s); continuing with a single speaker", exc)

    if transcript.duration <= 0:
        transcript.duration = media.duration
    _emit(progress, 0.95, f"Transcript ready · {len(transcript.words)} words")
    return transcript


def mock_transcript(media: MediaInfo) -> Transcript:
    """Deterministic transcript for demos/tests. No model download, no audio needed."""
    tokens = re.findall(r"\S+", DEMO_SCRIPT)
    duration = max(20.0, min(media.duration or 90.0, 240.0))
    # Slightly dynamic pacing so the render feels natural.
    weights = [1.0 + (0.35 if token.endswith((".", "?", "!")) else 0.0) for token in tokens]
    total_weight = sum(weights)
    cursor = 0.6
    words: list[Word] = []
    for token, weight in zip(tokens, weights, strict=True):
        span = max(0.16, (duration - 1.2) * weight / total_weight)
        words.append(Word(word=token, start=round(cursor, 3), end=round(cursor + span * 0.82, 3)))
        cursor += span
    segments: list[Segment] = []
    current: list[Word] = []
    for word in words:
        current.append(word)
        if word.word.endswith((".", "?", "!")) and len(current) >= 5:
            segments.append(
                Segment(
                    text=" ".join(item.word for item in current),
                    start=current[0].start,
                    end=current[-1].end,
                    words=current,
                )
            )
            current = []
    if current:
        segments.append(
            Segment(
                text=" ".join(item.word for item in current),
                start=current[0].start,
                end=current[-1].end,
                words=current,
            )
        )
    return Transcript(
        language="en",
        duration=duration,
        model="mock/demo-script",
        text=DEMO_SCRIPT,
        segments=segments,
        words=words,
        mock=True,
    )


def _emit(progress, fraction: float, message: str) -> None:
    log.info(message)
    if progress:
        progress(fraction, message)


def transcript_stats(transcript: Transcript) -> dict:
    words = len(transcript.words)
    duration = max(1.0, transcript.duration)
    return {
        "words": words,
        "segments": len(transcript.segments),
        "words_per_minute": round(words / duration * 60, 1),
        "speech_ratio": round(min(1.0, words / (duration * 3.2)), 3),
        "mock": transcript.mock,
    }
