"""LLM-backed viral scoring via Ollama (default) or any OpenAI-compatible endpoint."""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from typing import Protocol

import httpx

from ..config import settings
from ..logging import get_logger
from ..schemas import Candidate, ScoreBreakdown
from .heuristic import score_candidate

log = get_logger(__name__)


@dataclass
class Window:
    index: int
    start: float
    end: float
    text: str

    @property
    def duration(self) -> float:
        return self.end - self.start


class Scorer(Protocol):
    name: str

    def score(self, windows: list[Window]) -> list[Candidate]: ...


SYSTEM_PROMPT = """You are ClipForge's viral clip detector, a senior short-form editor.
You score transcript windows for TikTok, Reels and YouTube Shorts.

Score each axis 0-100:
- hook: does the first 3 seconds stop a scroll? (specific, surprising, second-person)
- emotion: stakes, vulnerability, tension or delight with a real arc
- quotability: short, repeatable, screenshot-worthy phrasing
- retention: does tension build toward a clear pay-off? no rambling
- shareability: would viewers comment, tag a friend, or argue?

Rules:
1. Prefer a 15-60 second subrange with a clean start and a pay-off. Never invent words.
2. Be harsh. 90+ is exceptional; 50 is average. Use the full range.
3. Return STRICT JSON only. No markdown, no commentary.
4. Keep hook_line verbatim (<= 90 chars) from the transcript. Title <= 60 chars, no clickbait lies.

Return exactly:
{"segments":[{"id":0,"hook":0,"emotion":0,"quotability":0,"retention":0,"shareability":0,
"overall":0,"best_start":0.0,"best_end":0.0,"hook_line":"...","title":"...","reasoning":"..."}]}
best_start and best_end are seconds RELATIVE to the start of that window."""


def _window_block(windows: list[Window]) -> str:
    parts = []
    for window in windows:
        parts.append(
            f"<window id={window.index} start={window.start:.2f} end={window.end:.2f} "
            f"duration={window.duration:.2f}>\n{window.text}\n</window>"
        )
    return "\n\n".join(parts)


def _extract_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return {"segments": parsed}
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, list):
                    return {"segments": parsed}
                return parsed if isinstance(parsed, dict) else {}
            except json.JSONDecodeError:
                pass
    return {}


def _num(payload: dict, key: str, default: float = 0) -> float:
    try:
        value = float(payload.get(key, default))
        if math.isnan(value) or math.isinf(value):
            return default
        return max(0.0, min(100.0, value))
    except (TypeError, ValueError):
        return default


class OllamaScorer:
    name = "ollama"

    def __init__(self, url: str, model: str, timeout: int, batch_size: int = 4):
        self.url = url.rstrip("/")
        self.model = model
        self.timeout = timeout
        self.batch_size = max(1, batch_size)

    def score(self, windows: list[Window]) -> list[Candidate]:
        results: list[Candidate] = []
        for batch in _chunks(windows, self.batch_size):
            results.extend(self._score_batch(batch))
        return results

    def _score_batch(self, batch: list[Window]) -> list[Candidate]:
        payload = {
            "model": self.model,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.2, "num_ctx": 8192, "num_predict": 1600},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "Score these windows. Return one object per window, same ids.\n\n"
                        + _window_block(batch)
                    ),
                },
            ],
        }
        with httpx.Client(timeout=self.timeout) as client:
            response = client.post(f"{self.url}/api/chat", json=payload)
            response.raise_for_status()
            data = response.json()
        raw = (data.get("message") or {}).get("content") or data.get("response") or ""
        candidates = parse_candidates(raw, batch)
        if not candidates:
            raise ValueError("Ollama returned no parseable candidates")
        return _fill_missing(candidates, batch)


class OpenAIScorer:
    name = "openai-compatible"

    def __init__(self, base_url: str, api_key: str, model: str, timeout: int, batch_size: int = 4):
        self.base_url = (base_url or "https://api.openai.com/v1").rstrip("/")
        self.api_key = api_key
        self.model = model or "gpt-4o-mini"
        self.timeout = timeout
        self.batch_size = max(1, batch_size)

    def score(self, windows: list[Window]) -> list[Candidate]:
        results: list[Candidate] = []
        for batch in _chunks(windows, self.batch_size):
            results.extend(self._score_batch(batch))
        return results

    def _score_batch(self, batch: list[Window]) -> list[Candidate]:
        payload = {
            "model": self.model,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "Score these windows. Return JSON with a `segments` array.\n\n"
                        + _window_block(batch)
                    ),
                },
            ],
        }
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        with httpx.Client(timeout=self.timeout) as client:
            response = client.post(
                f"{self.base_url}/chat/completions", json=payload, headers=headers
            )
            response.raise_for_status()
            data = response.json()
        raw = data["choices"][0]["message"]["content"]
        candidates = parse_candidates(raw, batch)
        if not candidates:
            raise ValueError("OpenAI-compatible endpoint returned no parseable candidates")
        return _fill_missing(candidates, batch)


class HybridScorer:
    """LLM first, deterministic fallback when it fails or omits a window."""

    def __init__(self, primary: Scorer, allow_fallback: bool = True):
        self.primary = primary
        self.allow_fallback = allow_fallback
        self.name = f"{primary.name}+heuristic"

    def score(self, windows: list[Window]) -> list[Candidate]:
        try:
            candidates = self.primary.score(windows)
            if candidates:
                return candidates
            raise ValueError("primary scorer returned nothing")
        except Exception as exc:
            if not self.allow_fallback:
                raise
            log.warning("LLM scoring failed (%s); using heuristic fallback", exc)
            return [heuristic_for_window(window) for window in windows]


def heuristic_for_window(window: Window) -> Candidate:
    candidate = Candidate(
        start=window.start,
        end=window.end,
        text=window.text,
        window_start=window.start,
        window_end=window.end,
    )
    return score_candidate(candidate)


def parse_candidates(raw: str, windows: list[Window]) -> list[Candidate]:
    payload = _extract_json(raw)
    items = payload.get("segments") or payload.get("results") or payload.get("clips") or []
    if isinstance(items, dict):
        items = list(items.values())
    by_index = {window.index: window for window in windows}
    output: list[Candidate] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        try:
            index = int(item.get("id", item.get("index", -1)))
        except (TypeError, ValueError):
            index = -1
        window = by_index.get(index)
        if window is None and len(windows) == 1:
            window = windows[0]
        if window is None:
            continue
        score = ScoreBreakdown(
            hook=_num(item, "hook"),
            emotion=_num(item, "emotion"),
            quotability=_num(item, "quotability"),
            retention=_num(item, "retention"),
            shareability=_num(item, "shareability"),
        )
        best_start = _clamp(_num(item, "best_start", 0.0), 0.0, window.duration)
        best_end = _clamp(_num(item, "best_end", window.duration), 0.0, window.duration)
        if best_end <= best_start + 5:
            best_start, best_end = 0.0, window.duration
        start = window.start + best_start
        end = window.start + best_end
        duration = end - start
        if duration < settings.clip_min_seconds:
            pad = (settings.clip_min_seconds - duration) / 2
            start = max(window.start, start - pad)
            end = min(window.end, end + pad)
        if duration > settings.clip_max_seconds:
            end = start + settings.clip_max_seconds
        text = window.text
        candidate = Candidate(
            start=start,
            end=end,
            text=text,
            score=score,
            overall=_num(item, "overall", score.overall()),
            reasoning=str(item.get("reasoning") or "").strip()[:400],
            title=str(item.get("title") or "").strip()[:80],
            hook_line=str(item.get("hook_line") or "").strip()[:120],
            source="llm",
            window_start=window.start,
            window_end=window.end,
        )
        if not candidate.reasoning:
            candidate.reasoning = "Scored by the local LLM on hook, emotion, quotability, retention and shareability."
        output.append(candidate)
    return output


def _fill_missing(candidates: list[Candidate], windows: list[Window]) -> list[Candidate]:
    """The LLM sometimes drops a window. Never lose a candidate to a parse quirk."""
    covered = {
        (round(c.window_start, 2), round(c.window_end, 2))
        for c in candidates
        if c.window_start is not None and c.window_end is not None
    }
    for window in windows:
        key = (round(window.start, 2), round(window.end, 2))
        if key not in covered:
            candidates.append(heuristic_for_window(window))
    return candidates


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _chunks(items: list[Window], size: int):
    for index in range(0, len(items), size):
        yield items[index : index + size]


def build_scorer() -> Scorer:
    backend = settings.llm_backend.lower().strip()
    if backend == "heuristic":
        return _HeuristicScorer()
    if backend == "openai":
        primary: Scorer = OpenAIScorer(
            base_url=settings.openai_base_url,
            api_key=settings.openai_api_key,
            model=settings.openai_model,
            timeout=settings.llm_timeout_seconds,
            batch_size=settings.llm_batch_size,
        )
    else:
        primary = OllamaScorer(
            url=settings.ollama_url,
            model=settings.ollama_model,
            timeout=settings.llm_timeout_seconds,
            batch_size=settings.llm_batch_size,
        )
    if settings.llm_fallback_heuristic:
        return HybridScorer(primary, allow_fallback=True)
    return primary


class _HeuristicScorer:
    name = "heuristic"

    def score(self, windows: list[Window]) -> list[Candidate]:
        return [heuristic_for_window(window) for window in windows]
