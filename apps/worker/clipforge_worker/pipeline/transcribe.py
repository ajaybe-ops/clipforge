"""STAGE 2 — local transcription with faster-whisper (word-level timestamps)."""

from __future__ import annotations

import re
from pathlib import Path
from threading import Lock

from ..config import settings
from ..ffmpeg_utils import extract_audio
from ..logging import get_logger
from ..providers import get_diarizer
from ..schemas import MediaInfo, Segment, Transcript, Word

log = get_logger(__name__)

_MODEL_CACHE: dict[tuple[str, str, str], object] = {}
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

    _emit(progress, 0.05, "Extracting 16 kHz mono audio")
    wav = extract_audio(media.path, workdir / "audio.wav")

    try:
        from faster_whisper import WhisperModel  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper is not installed. Install the worker extras, or run with "
            "`--mock-transcribe` for a zero-download demo."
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
