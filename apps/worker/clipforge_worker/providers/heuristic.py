"""Deterministic, zero-dependency viral scoring.

This is the safety net: if Ollama is down (or the user never installs it), ClipForge
still ranks clips with a transparent feature model. It is also the baseline the LLM
has to beat — run `pytest` to see the calibration cases.
"""

from __future__ import annotations

import re

from ..schemas import Candidate, ScoreBreakdown

HOOK_WORDS = {
    "secret", "nobody", "truth", "mistake", "wrong", "stop", "never", "always",
    "why", "how", "what", "million", "billion", "dollar", "free", "proven",
    "biggest", "worst", "best", "actually", "literally", "crazy", "insane",
    "shocking", "hate", "love", "fear", "money", "rich", "broke", "fail",
    "success", "warning", "danger", "exposed", "everyone", "first",
}

EMOTION_WORDS = {
    "love", "hate", "fear", "angry", "sad", "happy", "cry", "cried", "hurt",
    "pain", "dream", "regret", "proud", "shame", "scared", "terrified", "excited",
    "frustrated", "lonely", "grateful", "hopeless", "breakthrough", "failed",
    "failure", "win", "won", "lost", "loss", "brutal", "devastating", "amazing",
    "incredible", "beautiful", "disaster", "trauma", "healing", "fight", "war",
}

SHARE_WORDS = {
    "share", "comment", "tag", "follow", "agree", "disagree", "unpopular",
    "opinion", "debate", "controversial", "think", "believe", "everyone",
    "nobody", "most people", "you should", "try this", "save this", "send this",
}

PAYOFF_WORDS = {
    "so", "therefore", "that's why", "the result", "turns out", "in the end",
    "the lesson", "takeaway", "bottom line", "what happened", "the point",
    "which means", "and that", "finally", "eventually", "the truth is",
}

OPEN_LOOP_WORDS = {
    "but", "however", "here's", "the problem", "the crazy part", "what nobody",
    "until", "then", "suddenly", "the reason", "let me explain", "watch this",
}

IMPERATIVES = {
    "stop", "listen", "watch", "imagine", "think", "look", "remember", "never",
    "don't", "do", "try", "start", "quit", "save", "share",
}

QUESTION_STARTS = {"why", "how", "what", "when", "who", "where", "which", "can", "should", "do", "did"}

_TOKEN_RE = re.compile(r"[A-Za-z0-9']+")


def _tokens(text: str) -> list[str]:
    return [token.lower() for token in _TOKEN_RE.findall(text)]


def _sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    return [part.strip() for part in parts if part.strip()]


def _density(words: list[str], vocabulary: set[str]) -> float:
    return sum(1 for word in words if word in vocabulary) / max(1, len(words))


def score_text(
    text: str,
    duration: float,
    hook_text: str | None = None,
) -> tuple[ScoreBreakdown, str]:
    """Score a transcript window 0-100 on five explainable axes."""
    text = " ".join(text.split())
    words = _tokens(text)
    sentences = _sentences(text)
    word_count = max(1, len(words))
    duration = max(1.0, float(duration))
    density = word_count / duration
    hook = (hook_text or (sentences[0] if sentences else text)).lower()
    hook_tokens = _tokens(hook)
    tail = " ".join(words[-35:])
    unique_ratio = len(set(words)) / word_count
    avg_sentence = word_count / max(1, len(sentences))

    # ── HOOK ────────────────────────────────────────────────
    hook_score = 38.0
    if any(token in QUESTION_STARTS for token in hook_tokens[:3]):
        hook_score += 12
    if re.search(r"\b\d+(?:[.,]\d+)?\b", hook):
        hook_score += 7
    if any(token in {"you", "your", "we", "our"} for token in hook_tokens):
        hook_score += 8
    if any(token in HOOK_WORDS for token in hook_tokens):
        hook_score += 11
    if hook_tokens and hook_tokens[0] in IMPERATIVES:
        hook_score += 7
    if len(hook_tokens) <= 18:
        hook_score += 4
    if "!" in hook:
        hook_score += 3
    if any(word in hook for word in ("best", "worst", "biggest", "never", "always")):
        hook_score += 4

    # ── EMOTION ─────────────────────────────────────────────
    emotion_hits = sum(1 for word in words if word in EMOTION_WORDS)
    emotion_density = emotion_hits / word_count
    emotion_score = 36.0 + min(30.0, emotion_density * 420)
    if "!" in text:
        emotion_score += 5
    if re.search(r"\b(i|we|you)\b", text.lower()):
        emotion_score += 6
    contrast = sum(1 for marker in ("but", "however", "yet", "instead") if marker in words)
    emotion_score += min(9.0, contrast * 4)

    # ── QUOTABILITY ─────────────────────────────────────────
    short_sentences = sum(1 for sentence in sentences if len(_tokens(sentence)) <= 7)
    quotability = 38.0
    quotability += max(0.0, 12.0 - abs(avg_sentence - 12.0) * 0.8)
    quotability += min(10.0, (unique_ratio - 0.45) * 40)
    quotability += min(8.0, short_sentences * 3)
    if re.search(r"\b\d+(?:[.,]\d+)?\b", text):
        quotability += 6
    if any(marker in text.lower() for marker in ("like a", "is like", "as if", "the same as")):
        quotability += 5

    # ── RETENTION ───────────────────────────────────────────
    retention = 38.0
    if 2.0 <= density <= 4.6:
        retention += 14
    elif 1.2 <= density < 2.0:
        retention += 6
    open_loops = sum(1 for marker in OPEN_LOOP_WORDS if marker in text.lower())
    retention += min(12.0, open_loops * 4)
    if any(marker in tail for marker in PAYOFF_WORDS):
        retention += 12
    if text.count("?") >= 2:
        retention += 5
    if 22 <= duration <= 52:
        retention += 9
    elif duration <= 60:
        retention += 3

    # ── SHAREABILITY ────────────────────────────────────────
    shareability = 34.0
    share_hits = sum(1 for marker in SHARE_WORDS if marker in text.lower())
    shareability += min(20.0, share_hits * 7)
    if any(
        marker in text.lower()
        for marker in ("unpopular", "controversial", "nobody talks", "most people", "i disagree")
    ):
        shareability += 12
    if any(token in {"you", "your"} for token in words):
        shareability += 7
    if re.search(r"\b\d+\s+(?:things|ways|steps|reasons|mistakes|rules)\b", text.lower()):
        shareability += 8
    if any(marker in text.lower() for marker in ("agree", "disagree", "what do you think", "tell me")):
        shareability += 8

    scores = ScoreBreakdown(
        hook=_round(hook_score),
        emotion=_round(emotion_score),
        quotability=_round(quotability),
        retention=_round(retention),
        shareability=_round(shareability),
    )
    return scores, explain(scores, duration, density, open_loops)


def _round(value: float) -> float:
    return float(max(5, min(98, round(value))))


def explain(
    scores: ScoreBreakdown,
    duration: float,
    density: float,
    open_loops: int,
) -> str:
    ranked = sorted(
        [
            ("hook", scores.hook, "a strong opening line"),
            ("emotion", scores.emotion, "emotional language and stakes"),
            ("quotability", scores.quotability, "short, repeatable phrasing"),
            ("retention", scores.retention, "tension and a late pay-off"),
            ("shareability", scores.shareability, "comment-bait and relatability"),
        ],
        key=lambda item: item[1],
        reverse=True,
    )
    first, second = ranked[0], ranked[1]
    rhythm = "fast" if density > 3.2 else "measured" if density > 1.8 else "slow"
    return (
        f"Strongest on {first[0]} — {first[2]} ({first[1]:.0f}/100) — and "
        f"{second[0]} — {second[2]} ({second[1]:.0f}/100). "
        f"{duration:.0f}s at a {rhythm} speaking pace"
        + (f" with {open_loops} open loops." if open_loops else ".")
    )


def score_candidate(candidate: Candidate, hook_text: str | None = None) -> Candidate:
    hook = hook_text or candidate.text[:220]
    scores, reasoning = score_text(candidate.text, candidate.duration, hook_text=hook)
    candidate.score = scores
    candidate.overall = scores.overall()
    candidate.reasoning = reasoning
    candidate.source = "heuristic"
    return candidate


def calibration_examples() -> list[dict]:
    """Used by the CLI `doctor` command and tests. Keeps the heuristic honest."""
    return [
        {
            "label": "hook-heavy",
            "text": (
                "Stop doing this if you want to grow. Nobody tells you the truth: "
                "your first ten videos are supposed to fail. I lost $40,000 learning this, "
                "and here's the crazy part — the fix takes five minutes."
            ),
            "duration": 32,
        },
        {
            "label": "boring",
            "text": (
                "Today we will review the agenda for the quarterly planning session. "
                "First, the committee will discuss the schedule, then we will review "
                "the documentation and confirm the meeting room."
            ),
            "duration": 34,
        },
    ]
