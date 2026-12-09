"""Optional speaker diarization behind a tiny interface.

`noop` keeps the pipeline 100% offline with zero extra downloads. `pyannote` is
wired but only imports when selected and an HF token is present.
"""

from __future__ import annotations

from pathlib import Path

from ..config import settings
from ..logging import get_logger
from ..schemas import Transcript

log = get_logger(__name__)


class Diarizer:
    name = "noop"

    def assign(self, transcript: Transcript, audio_path: Path) -> Transcript:
        return transcript


class PyannoteDiarizer(Diarizer):
    name = "pyannote"

    def __init__(self) -> None:
        if not settings.hf_token:
            raise RuntimeError("HF_TOKEN is required for pyannote diarization")
        from pyannote.audio import Pipeline  # type: ignore

        self.pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=settings.hf_token,
        )

    def assign(self, transcript: Transcript, audio_path: Path) -> Transcript:
        annotation = self.pipeline(str(audio_path))
        turns = [
            (turn.start, turn.end, str(speaker))
            for turn, _, speaker in annotation.itertracks(yield_label=True)
        ]
        speakers = sorted({turn[2] for turn in turns})
        for word in transcript.words:
            midpoint = (word.start + word.end) / 2
            word.speaker = _speaker_at(turns, midpoint)
        for segment in transcript.segments:
            segment.speaker = _speaker_at(turns, (segment.start + segment.end) / 2)
            for word in segment.words:
                word.speaker = _speaker_at(turns, (word.start + word.end) / 2)
        transcript.speakers = speakers
        return transcript


def _speaker_at(turns: list[tuple[float, float, str]], t: float) -> str | None:
    for start, end, speaker in turns:
        if start <= t <= end:
            return speaker
    return None


def get_diarizer() -> Diarizer:
    backend = settings.diarization_backend.lower().strip()
    if backend == "pyannote":
        try:
            return PyannoteDiarizer()
        except Exception as exc:
            log.warning("pyannote unavailable (%s); continuing without diarization", exc)
    return Diarizer()
