from clipforge_worker.ffmpeg_utils import parse_ass_time
from clipforge_worker.pipeline.captions import build_ass, build_srt
from clipforge_worker.pipeline.styles import CAPTION_STYLES
from clipforge_worker.schemas import Word


def _words():
    return [
        Word(word="Nobody", start=100.00, end=100.32),
        Word(word="tells", start=100.32, end=100.58),
        Word(word="you", start=100.58, end=100.80),
        Word(word="this", start=100.80, end=101.10),
        Word(word="about", start=101.10, end=101.44),
        Word(word="money", start=101.44, end=101.90),
    ]


def test_ten_caption_styles_exist():
    assert len(CAPTION_STYLES) == 10
    assert {"hormozi", "karaoke", "mrbeast", "minimal", "boldbox", "neon", "podcast", "pop", "impact", "clean"} == set(
        CAPTION_STYLES
    )


def test_ass_has_one_event_per_word_and_clip_local_timing():
    ass = build_ass(_words(), style="hormozi", offset=100.0)
    dialogues = [line for line in ass.splitlines() if line.startswith("Dialogue:")]
    assert len(dialogues) == len(_words())
    first = dialogues[0]
    start = parse_ass_time(first.split(",")[1])
    end = parse_ass_time(first.split(",")[2])
    assert 0.0 <= start < 0.05
    assert end > start
    assert "NOBODY" in first


def test_caption_sync_is_within_100ms():
    ass = build_ass(_words(), style="karaoke", offset=100.0)
    dialogues = [line for line in ass.splitlines() if line.startswith("Dialogue:")]
    starts = [parse_ass_time(line.split(",")[1]) for line in dialogues]
    offsets = [abs(starts[i] - (word.start - 100.0)) for i, word in enumerate(_words())]
    # ASS stores centiseconds, so this should be <= 10ms per word.
    assert max(offsets) <= 0.011


def test_active_word_gets_highlight_and_reset():
    ass = build_ass(_words(), style="hormozi", offset=100.0, emoji=False)
    assert "\\c&H0015CCFA" in ass  # yellow #FACC15 in ASS BGR
    assert "\\r" in ass
    assert "🤯" not in ass


def test_emoji_injection_is_opt_in():
    ass = build_ass(_words(), style="hormozi", offset=100.0, emoji=True)
    assert "💰" in ass
    ass_off = build_ass(_words(), style="minimal", offset=100.0, emoji=False)
    assert "💰" not in ass_off


def test_uppercase_style_casing():
    upper = build_ass(_words(), style="mrbeast", offset=100.0, emoji=False)
    assert "NOBODY" in upper
    clean = build_ass(_words(), style="clean", offset=100.0, emoji=False)
    assert "Nobody" in clean


def test_srt_fallback_is_generated():
    srt = build_srt(_words(), offset=100.0)
    assert "00:00:00,000 --> " in srt
    assert "Nobody tells you this" in srt


def test_playres_matches_vertical_export():
    ass = build_ass(_words(), style="hormozi", offset=100.0)
    assert "PlayResX: 1080" in ass
    assert "PlayResY: 1920" in ass
