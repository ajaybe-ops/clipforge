"""STAGE 3 — viral moment detection.

Sliding transcript windows → LLM/heuristic scoring → boundary snapping →
overlap-aware selection. The output is explainable: every clip carries a
five-axis breakdown and a human-readable reason.
"""

from __future__ import annotations

import math
import re
from bisect import bisect_left
from pathlib import Path

from ..config import settings
from ..logging import get_logger
from ..providers.llm import Window, build_scorer
from ..schemas import Candidate, Transcript, Word, make_hook_line

log = get_logger(__name__)


def build_windows(
    transcript: Transcript,
    window_seconds: int | None = None,
    overlap_seconds: int | None = None,
) -> list[Window]:
    window_seconds = window_seconds or settings.candidate_window_seconds
    overlap_seconds = overlap_seconds or settings.candidate_overlap_seconds
    duration = max(1.0, transcript.duration)
    step = max(1, window_seconds - overlap_seconds)
    words = sorted(transcript.words, key=lambda w: w.start)
    starts = [word.start for word in words]

    if duration <= window_seconds + 1:
        text = transcript.text or " ".join(w.word for w in words)
        return [Window(index=0, start=0.0, end=duration, text=text.strip())] if text.strip() else []

    starts_at: list[float] = []
    cursor = 0.0
    while cursor + window_seconds < duration:
        starts_at.append(cursor)
        cursor += step
    starts_at.append(max(0.0, duration - window_seconds))

    windows: list[Window] = []
    for start in starts_at:
        end = min(duration, start + window_seconds)
        if words:
            left = bisect_left(starts, start)
            right = bisect_left(starts, end)
            # Include a word that starts just before the boundary.
            left = max(0, left - 1)
            chunk = words[left:right]
            text = " ".join(word.word for word in chunk).strip()
        else:
            text = transcript.text_between(start, end)
        if len(re.findall(r"\w+", text)) < 8:
            continue
        windows.append(Window(index=len(windows), start=start, end=end, text=text))
    if not windows:
        return [Window(index=0, start=0.0, end=duration, text=transcript.text)]
    return windows


def detect_moments(
    transcript: Transcript,
    duration: float,
    media_path: str | Path | None = None,
    progress=None,
    scene_cuts: list[float] | None = None,
) -> list[Candidate]:
    windows = build_windows(transcript)
    _emit(progress, 0.05, f"Scoring {len(windows)} candidate windows")
    scorer = build_scorer()
    log.info("viral scorer: %s", scorer.name)
    try:
        candidates = scorer.score(windows)
    except Exception as exc:
        raise RuntimeError(f"Viral detection failed: {exc}") from exc

    _emit(progress, 0.55, f"Scoring complete · refining {len(candidates)} moments")
    if scene_cuts is None and media_path:
        scene_cuts = detect_scene_cuts(media_path)

    refined: list[Candidate] = []
    for candidate in candidates:
        candidate = _refine(candidate, transcript, duration, scene_cuts or [])
        if candidate.duration >= settings.clip_min_seconds - 0.5:
            refined.append(candidate)

    selected = select_candidates(refined, duration)
    _emit(progress, 0.95, f"Selected {len(selected)} postable moments")
    return selected


def select_candidates(candidates: list[Candidate], duration: float) -> list[Candidate]:
    """Greedy ranking with overlap + near-duplicate suppression."""
    ranked = sorted(candidates, key=lambda c: c.overall, reverse=True)
    selected: list[Candidate] = []
    target = _target_count(duration, len(ranked))
    for candidate in ranked:
        if len(selected) >= target:
            break
        duplicate = False
        for existing in selected:
            if overlap_ratio(candidate, existing) > 0.52:
                duplicate = True
                break
            if text_similarity(candidate.text, existing.text) > 0.72:
                duplicate = True
                break
        if not duplicate:
            selected.append(candidate)
    selected.sort(key=lambda c: c.overall, reverse=True)
    for candidate in selected:
        candidate.source = candidate.source if candidate.source == "llm" else "merged"
        if not candidate.title:
            candidate.title = make_hook_line(candidate.text, 60)
    _dedupe_titles(selected)
    return selected


def _target_count(duration: float, available: int) -> int:
    hours = duration / 3600
    if hours < 0.08:  # under ~5 minutes
        target = 3
    else:
        target = max(settings.min_clips, math.ceil(hours * settings.max_clips_per_hour))
    return max(1, min(available, target))


def _refine(
    candidate: Candidate,
    transcript: Transcript,
    duration: float,
    scene_cuts: list[float],
) -> Candidate:
    start, end = snap_to_words(candidate.start, candidate.end, transcript.words, duration)
    start, end = snap_to_scenes(start, end, scene_cuts, duration)
    start = max(0.0, min(start, duration - 1.0))
    end = max(start + 1.0, min(end, duration))
    if end - start > settings.clip_max_seconds:
        end = start + settings.clip_max_seconds
    if end - start < settings.clip_min_seconds:
        deficit = settings.clip_min_seconds - (end - start)
        start = max(0.0, start - deficit / 2)
        end = min(duration, end + deficit / 2)
        if end - start < settings.clip_min_seconds and start == 0:
            end = min(duration, start + settings.clip_min_seconds)
    candidate.start = round(start, 2)
    candidate.end = round(end, 2)
    text = transcript.text_between(candidate.start, candidate.end)
    if len(text.split()) > 4:
        candidate.text = text
    candidate.hook_line = make_hook_line(candidate.text)
    if not candidate.title:
        candidate.title = make_hook_line(candidate.text, 60)
    if not candidate.reasoning:
        candidate.reasoning = "Selected by the viral engine on hook, emotion, quotability, retention and shareability."
    return candidate


def snap_to_words(
    start: float,
    end: float,
    words: list[Word],
    duration: float,
    tolerance: float = 0.7,
) -> tuple[float, float]:
    if not words:
        return max(0.0, start), min(duration, end)
    ordered = sorted(words, key=lambda w: w.start)
    starts = [word.start for word in ordered]
    ends = [word.end for word in ordered]
    left = _nearest(starts, start, tolerance)
    right = _nearest(ends, end, tolerance)
    if left is None:
        left = start
    if right is None:
        right = end
    if right <= left:
        right = min(duration, left + settings.clip_min_seconds)
    return float(left), float(right)


def _nearest(values: list[float], target: float, tolerance: float) -> float | None:
    """Binary-search the closest timestamp within tolerance."""
    if not values:
        return None
    index = bisect_left(values, target)
    best: float | None = None
    best_distance = tolerance
    for candidate_index in (index - 1, index):
        if 0 <= candidate_index < len(values):
            distance = abs(values[candidate_index] - target)
            if distance <= best_distance:
                best = values[candidate_index]
                best_distance = distance
    return best


def snap_to_scenes(
    start: float,
    end: float,
    cuts: list[float],
    duration: float,
    tolerance: float = 1.25,
) -> tuple[float, float]:
    """Prefer cutting on a scene boundary when it doesn't break the duration budget."""
    if not cuts:
        return start, end
    new_start = min(cuts, key=lambda cut: abs(cut - start)) if cuts else start
    new_end = min(cuts, key=lambda cut: abs(cut - end)) if cuts else end
    if abs(new_start - start) <= tolerance and abs(new_end - end) <= tolerance:
        if new_end - new_start >= settings.clip_min_seconds and new_end - new_start <= settings.clip_max_seconds:
            return new_start, new_end
    return start, end


def detect_scene_cuts(path: str | Path) -> list[float]:
    try:
        from scenedetect import ContentDetector, detect  # type: ignore
    except ImportError:
        log.debug("PySceneDetect not installed; skipping scene snapping")
        return []
    try:
        scenes = detect(str(path), ContentDetector(threshold=27.0, min_scene_len=15))
    except Exception as exc:
        log.warning("Scene detection failed (%s); skipping", exc)
        return []
    cuts = [scene[0].get_seconds() for scene in scenes]
    log.info("detected %s scene boundaries", len(cuts))
    return [float(cut) for cut in cuts]


def overlap_ratio(a: Candidate, b: Candidate) -> float:
    intersection = max(0.0, min(a.end, b.end) - max(a.start, b.start))
    return intersection / max(0.001, min(a.duration, b.duration))


def text_similarity(a: str, b: str) -> float:
    left = set(re.findall(r"[a-z0-9']+", a.lower()))
    right = set(re.findall(r"[a-z0-9']+", b.lower()))
    if not left or not right:
        return 0.0
    return len(left & right) / len(left | right)


def _dedupe_titles(candidates: list[Candidate]) -> None:
    seen: dict[str, int] = {}
    for candidate in candidates:
        title = candidate.title.strip() or "Untitled moment"
        seen[title] = seen.get(title, 0) + 1
        if seen[title] > 1:
            candidate.title = f"{title} ({seen[title]})"


def _emit(progress, fraction: float, message: str) -> None:
    log.info(message)
    if progress:
        progress(fraction, message)
