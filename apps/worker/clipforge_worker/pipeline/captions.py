"""ASS subtitle generation with word-level karaoke highlighting.

Timing is stored with centisecond precision (10 ms), comfortably inside the
100 ms caption-sync budget. Emoji injection is opt-in per style.
"""

from __future__ import annotations

import re
from pathlib import Path

from ..config import settings
from ..schemas import Word
from .styles import CAPTION_STYLES, CaptionStyle, get_caption_style

EMOJI_MAP = {
    "money": "💰", "cash": "💰", "rich": "🤑", "broke": "💸", "dollar": "💵",
    "love": "❤️", "heart": "❤️", "crazy": "🤯", "insane": "🤯", "shocking": "😱",
    "fire": "🔥", "hot": "🔥", "idea": "💡", "secret": "🤫", "warning": "⚠️",
    "stop": "🛑", "win": "🏆", "won": "🏆", "fail": "💀", "failed": "💀",
    "growth": "📈", "brain": "🧠", "time": "⏰", "fast": "⚡",
    "truth": "💯", "best": "🥇", "worst": "🤮", "scared": "😨", "cry": "😭",
}

_PUNCT_BREAK = re.compile(r"[.!?]$")
_CLAUSE_BREAK = re.compile(r"[,;:]$")


def _ass_color(hex_value: str, alpha: int = 0) -> str:
    value = hex_value.lstrip("#")
    if len(value) == 3:
        value = "".join(char * 2 for char in value)
    red, green, blue = value[0:2], value[2:4], value[4:6]
    return f"&H{alpha:02X}{blue}{green}{red}".upper()


def _timestamp(seconds: float) -> str:
    seconds = max(0.0, seconds)
    hours = int(seconds // 3600)
    minutes = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    centis = int(round((seconds - int(seconds)) * 100))
    if centis >= 100:
        secs += 1
        centis -= 100
    if secs >= 60:
        minutes += 1
        secs -= 60
    return f"{hours}:{minutes:02d}:{secs:02d}.{centis:02d}"


def _clean_word(word: str) -> str:
    return word.replace("\\", "").replace("{", "(").replace("}", ")").replace("\n", " ").strip()


def _style_line(style: CaptionStyle) -> str:
    return (
        f"Style: {style.name},{style.font},{style.font_size},{_ass_color(style.primary)},{_ass_color(style.active)},{_ass_color(style.outline_color)},{_ass_color(style.back_color, alpha=0x40 if style.border_style == 3 else 0x80)},"
        f"{-1 if style.bold else 0},0,0,0,100,100,{style.spacing},0,{style.border_style},{style.outline},{style.shadow},"
        f"{style.alignment},60,60,{style.margin_v},1"
    )


def _build_cues(words: list[Word], style: CaptionStyle) -> list[list[Word]]:
    cues: list[list[Word]] = []
    current: list[Word] = []

    for word in words:
        if not word.word.strip():
            continue
        if current:
            gap = word.start - current[-1].end
            projected_chars = sum(len(item.word) + 1 for item in current) + len(word.word)
            projected_duration = word.end - current[0].start
            should_break = (
                gap > 0.9
                or len(current) >= style.max_words
                or projected_chars > style.max_chars
                or projected_duration > style.max_cue_seconds
                or _PUNCT_BREAK.search(current[-1].word) is not None
            )
            if should_break:
                cues.append(current)
                current = []
        current.append(word)
        if _PUNCT_BREAK.search(word.word) and len(current) >= 2:
            cues.append(current)
            current = []
    if current:
        cues.append(current)
    return cues


def build_ass(
    words: list[Word],
    style: CaptionStyle | str = "hormozi",
    emoji: bool | None = None,
    offset: float = 0.0,
) -> str:
    """Build a complete ASS document. `offset` shifts words into clip-local time."""
    style = get_caption_style(style) if isinstance(style, str) else style
    use_emoji = style.emoji if emoji is None else emoji
    local_words = [
        Word(word=w.word, start=max(0.0, w.start - offset), end=max(0.0, w.end - offset), speaker=w.speaker)
        for w in words
        if w.end - offset > 0
    ]
    header = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "YCbCr Matrix: TV.709",
        f"PlayResX: {settings.render_width}",
        f"PlayResY: {settings.render_height}",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, "
        "BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, "
        "BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        _style_line(style),
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    events: list[str] = []
    base_color = _ass_color(style.primary)
    active_color = _ass_color(style.active)

    for cue in _build_cues(local_words, style):
        if not cue:
            continue
        for index, word in enumerate(cue):
            start = max(0.0, word.start)
            if index + 1 < len(cue):
                end = max(word.end, min(cue[index + 1].start, word.end + 0.35))
            else:
                end = max(word.end, word.end + 0.28)
            end = max(start + 0.08, end)
            pieces: list[str] = []
            for position, item in enumerate(cue):
                token = _clean_word(item.word)
                if style.uppercase:
                    token = token.upper()
                if not token:
                    continue
                if position == index:
                    highlight = (
                        f"{{\\c{active_color}\\fscx108\\fscy108}}{token}"
                        f"{{\\r\\c{base_color}\\fscx100\\fscy100}}"
                    )
                    if (
                        use_emoji
                        and settings.emoji_injection
                        and token.lower().strip(".,!?;:") in EMOJI_MAP
                    ):
                        highlight += " " + EMOJI_MAP[token.lower().strip(".,!?;:")]
                    pieces.append(highlight)
                else:
                    pieces.append(token)
            text = " ".join(pieces).strip()
            if not text:
                continue
            events.append(
                f"Dialogue: 0,{_timestamp(start)},{_timestamp(end)},{style.name},,0,0,0,,{text}"
            )
    return "\n".join(header + events) + "\n"


def write_ass(
    words: list[Word],
    clip_start: float,
    out_path: str | Path,
    style: str = "hormozi",
    emoji: bool | None = None,
) -> Path:
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(build_ass(words, style=style, emoji=emoji, offset=clip_start), encoding="utf-8")
    return out_path


def build_srt(words: list[Word], offset: float = 0.0) -> str:
    """Plain SRT for platforms that want a sidecar caption file."""
    style = CAPTION_STYLES["clean"]
    lines: list[str] = []
    for index, cue in enumerate(_build_cues(words, style), start=1):
        if not cue:
            continue
        start = max(0.0, cue[0].start - offset)
        end = max(start + 0.2, cue[-1].end - offset)
        text = " ".join(_clean_word(word.word) for word in cue)
        lines.extend([str(index), f"{_srt_time(start)} --> {_srt_time(end)}", text, ""])
    return "\n".join(lines)


def _srt_time(seconds: float) -> str:
    millis = int(round(seconds * 1000))
    hours, rem = divmod(millis, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    secs, ms = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"
