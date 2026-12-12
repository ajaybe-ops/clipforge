from pathlib import Path

from PIL import Image

from clipforge_worker.pipeline.styles import CAPTION_STYLES
from clipforge_worker.pipeline.thumbs import (
    _accent_palette,
    _frame_score,
    _wrap,
    compose_thumbnail,
)


def test_wrap_limits_lines_and_uppercases():
    lines = _wrap("Nobody tells you the truth about making money on the internet", 12, 3)
    assert 1 <= len(lines) <= 3
    assert all(line == line.upper() for line in lines)


def test_accent_palette_keeps_brand_hue():
    palette = _accent_palette("#FF4D1A", 4)
    assert len(palette) == 4
    for hex_value in palette:
        red, green, blue = (int(hex_value[index : index + 2], 16) for index in (1, 3, 5))
        assert red > green > blue, f"{hex_value} drifted outside the sodium family"


def test_thumbnail_composition_is_vertical_and_readable(tmp_path: Path):
    frame = tmp_path / "frame.jpg"
    image = Image.new("RGB", (1280, 720), (40, 20, 80))
    for x in range(1280):
        for y in range(0, 720, 8):
            image.putpixel((x, y), (x % 255, y % 255, 120))
    image.save(frame, quality=90)

    output = tmp_path / "thumb.jpg"
    compose_thumbnail(frame, output, "Nobody tells you the truth", 87, "#FF4D1A", variant=0)

    assert output.exists()
    with Image.open(output) as result:
        assert result.size == (1080, 1920)
        assert result.mode == "RGB"


def test_frame_score_is_non_negative(tmp_path: Path):
    frame = tmp_path / "frame.jpg"
    Image.new("RGB", (640, 360), (10, 10, 10)).save(frame)
    assert _frame_score(frame) >= 0


def test_all_styles_have_renderable_metrics():
    for style in CAPTION_STYLES.values():
        assert 40 <= style.font_size <= 120
        assert style.max_words >= 2
        assert style.max_chars >= 10
        assert style.max_cue_seconds > 0.5
