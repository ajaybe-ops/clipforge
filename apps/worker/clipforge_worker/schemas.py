"""Pipeline data contracts shared by CLI, Celery tasks, and the REST API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class Word(BaseModel):
    word: str
    start: float
    end: float
    speaker: str | None = None

    @model_validator(mode="after")
    def _order(self) -> Word:
        if self.end < self.start:
            self.end = self.start
        return self


class Segment(BaseModel):
    text: str
    start: float
    end: float
    speaker: str | None = None
    words: list[Word] = Field(default_factory=list)


class Transcript(BaseModel):
    language: str = "en"
    duration: float = 0.0
    model: str = "unknown"
    text: str = ""
    segments: list[Segment] = Field(default_factory=list)
    words: list[Word] = Field(default_factory=list)
    speakers: list[str] = Field(default_factory=list)
    mock: bool = False

    def words_between(self, start: float, end: float) -> list[Word]:
        return [w for w in self.words if w.end > start and w.start < end]

    def text_between(self, start: float, end: float) -> str:
        words = self.words_between(start, end)
        if words:
            return join_words([w.word for w in words])
        return " ".join(s.text for s in self.segments if s.end > start and s.start < end)


class ScoreBreakdown(BaseModel):
    hook: float = 0
    emotion: float = 0
    quotability: float = 0
    retention: float = 0
    shareability: float = 0

    @field_validator("*")
    @classmethod
    def _clamp(cls, value: float) -> float:
        return max(0.0, min(100.0, float(value)))

    def overall(self) -> float:
        return round(
            self.hook * 0.28
            + self.emotion * 0.18
            + self.quotability * 0.18
            + self.retention * 0.20
            + self.shareability * 0.16,
            1,
        )


class Candidate(BaseModel):
    start: float
    end: float
    text: str = ""
    score: ScoreBreakdown = Field(default_factory=ScoreBreakdown)
    overall: float = 0
    reasoning: str = ""
    title: str = ""
    hook_line: str = ""
    source: Literal["llm", "heuristic", "merged"] = "heuristic"
    window_start: float | None = None
    window_end: float | None = None

    @model_validator(mode="after")
    def _normalize(self) -> Candidate:
        self.start = max(0.0, self.start)
        self.end = max(self.start + 1.0, self.end)
        if not self.overall:
            self.overall = self.score.overall()
        if not self.hook_line:
            self.hook_line = make_hook_line(self.text)
        if not self.title:
            self.title = make_title(self.hook_line)
        return self

    @property
    def duration(self) -> float:
        return self.end - self.start


class RenderResult(BaseModel):
    clip_id: str
    video_path: str
    duration: float
    width: int = 1080
    height: int = 1920
    render_ms: int = 0
    caption_path: str | None = None
    thumbnail_paths: list[str] = Field(default_factory=list)
    thumbnails: list[dict] = Field(default_factory=list)


class MediaInfo(BaseModel):
    path: str
    duration: float
    width: int
    height: int
    fps: float = 30.0
    has_audio: bool = True
    video_codec: str = ""
    audio_codec: str = ""
    size_bytes: int = 0


class ThumbnailArtifact(BaseModel):
    variant: int
    path: str
    prompt: str
    overlay_text: str
    provider: str


class WebhookPayload(BaseModel):
    event: str
    project_id: str
    clip_id: str | None = None
    data: dict = Field(default_factory=dict)
    timestamp: str


def join_words(words: list[str]) -> str:
    text = ""
    for raw in words:
        word = raw.strip()
        if not word:
            continue
        if not text:
            text = word
        elif word[0] in ",.!?;:%)]}" or word.startswith("'"):
            text += word
        else:
            text += " " + word
    return text


def make_hook_line(text: str, limit: int = 90) -> str:
    clean = " ".join(text.split())
    if not clean:
        return "Watch this"
    for sep in (". ", "? ", "! ", "; "):
        idx = clean.find(sep)
        if 8 <= idx <= limit:
            return clean[: idx + 1].strip()
    if len(clean) <= limit:
        return clean
    return clean[:limit].rsplit(" ", 1)[0].strip() + "…"


def make_title(hook: str, limit: int = 60) -> str:
    clean = hook.strip().rstrip(".!?…")
    if len(clean) > limit:
        clean = clean[:limit].rsplit(" ", 1)[0]
    return clean[:1].upper() + clean[1:] if clean else "Untitled moment"
