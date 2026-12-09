"""Ten editable caption styles. Values map directly to ASS subtitle fields."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CaptionStyle:
    id: str
    name: str
    font: str
    font_size: int
    primary: str          # hex, inactive words
    active: str           # hex, currently spoken word
    outline_color: str
    back_color: str
    outline: float
    shadow: float
    bold: bool
    uppercase: bool
    alignment: int        # ASS numpad alignment
    margin_v: int
    max_words: int
    max_chars: int
    max_cue_seconds: float
    border_style: int = 1  # 1 = outline, 3 = opaque box
    emoji: bool = True
    spacing: float = 0


CAPTION_STYLES: dict[str, CaptionStyle] = {
    "hormozi": CaptionStyle(
        id="hormozi", name="Hormozi", font="Arial Black", font_size=88,
        primary="#FFFFFF", active="#FACC15", outline_color="#000000", back_color="#000000",
        outline=7, shadow=2, bold=True, uppercase=True, alignment=2, margin_v=330,
        max_words=4, max_chars=22, max_cue_seconds=2.4, emoji=True, spacing=1,
    ),
    "karaoke": CaptionStyle(
        id="karaoke", name="Karaoke", font="Arial", font_size=76,
        primary="#FFFFFF", active="#22C55E", outline_color="#050505", back_color="#000000",
        outline=5, shadow=1, bold=True, uppercase=False, alignment=2, margin_v=300,
        max_words=5, max_chars=28, max_cue_seconds=2.8, emoji=False,
    ),
    "mrbeast": CaptionStyle(
        id="mrbeast", name="MrBeast", font="Arial Black", font_size=100,
        primary="#FDE047", active="#FFFFFF", outline_color="#1E3A8A", back_color="#000000",
        outline=9, shadow=3, bold=True, uppercase=True, alignment=2, margin_v=340,
        max_words=3, max_chars=18, max_cue_seconds=1.8, emoji=True, spacing=1.5,
    ),
    "minimal": CaptionStyle(
        id="minimal", name="Minimal", font="Arial", font_size=56,
        primary="#F4F4F5", active="#FFFFFF", outline_color="#000000", back_color="#000000",
        outline=2, shadow=1, bold=False, uppercase=False, alignment=2, margin_v=250,
        max_words=6, max_chars=34, max_cue_seconds=3.2, emoji=False,
    ),
    "boldbox": CaptionStyle(
        id="boldbox", name="Bold Box", font="Arial Black", font_size=72,
        primary="#FFFFFF", active="#FACC15", outline_color="#000000", back_color="#000000",
        outline=0, shadow=0, bold=True, uppercase=True, alignment=2, margin_v=300,
        max_words=4, max_chars=20, max_cue_seconds=2.4, border_style=3, emoji=False,
    ),
    "neon": CaptionStyle(
        id="neon", name="Neon", font="Arial Black", font_size=82,
        primary="#E0FFFF", active="#F0ABFC", outline_color="#0E7490", back_color="#000000",
        outline=4, shadow=3, bold=True, uppercase=True, alignment=2, margin_v=320,
        max_words=4, max_chars=22, max_cue_seconds=2.2, emoji=True, spacing=1,
    ),
    "podcast": CaptionStyle(
        id="podcast", name="Podcast", font="Georgia", font_size=62,
        primary="#FAFAFA", active="#A78BFA", outline_color="#111111", back_color="#000000",
        outline=3, shadow=2, bold=True, uppercase=True, alignment=2, margin_v=360,
        max_words=6, max_chars=30, max_cue_seconds=3.0, emoji=False,
    ),
    "pop": CaptionStyle(
        id="pop", name="Pop", font="Arial Black", font_size=84,
        primary="#FFFFFF", active="#F472B6", outline_color="#4C1D95", back_color="#000000",
        outline=6, shadow=3, bold=True, uppercase=True, alignment=2, margin_v=330,
        max_words=4, max_chars=20, max_cue_seconds=2.2, emoji=True,
    ),
    "impact": CaptionStyle(
        id="impact", name="Impact", font="Impact", font_size=92,
        primary="#F5F5F5", active="#F87171", outline_color="#000000", back_color="#000000",
        outline=6, shadow=2, bold=False, uppercase=True, alignment=2, margin_v=320,
        max_words=4, max_chars=20, max_cue_seconds=2.1, emoji=False, spacing=0.5,
    ),
    "clean": CaptionStyle(
        id="clean", name="Clean", font="Arial", font_size=58,
        primary="#FAFAFA", active="#60A5FA", outline_color="#0A0A0A", back_color="#000000",
        outline=3, shadow=1, bold=True, uppercase=False, alignment=2, margin_v=270,
        max_words=7, max_chars=38, max_cue_seconds=3.4, emoji=False,
    ),
}


def get_caption_style(style_id: str | None) -> CaptionStyle:
    return CAPTION_STYLES.get((style_id or "").lower(), CAPTION_STYLES["hormozi"])
