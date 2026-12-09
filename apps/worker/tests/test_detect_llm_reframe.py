from clipforge_worker.pipeline.reframe import build_x_expression, plan_crop
from clipforge_worker.providers.llm import Window, _fill_missing, parse_candidates
from clipforge_worker.schemas import MediaInfo


def test_parse_fenced_llm_json_and_map_relative_range():
    windows = [Window(index=0, start=30.0, end=75.0, text="a b c")]
    raw = """```json
    {"segments": [{"id": 0, "hook": 91, "emotion": 70, "quotability": 80,
    "retention": 85, "shareability": 77, "overall": 83, "best_start": 5.0,
    "best_end": 35.0, "hook_line": "Nobody tells you this", "title": "The truth",
    "reasoning": "Strong specific promise."}]}
    ```"""
    candidates = parse_candidates(raw, windows)
    assert len(candidates) == 1
    clip = candidates[0]
    assert clip.start == 35.0
    assert clip.end == 65.0
    assert clip.overall == 83
    assert clip.title == "The truth"
    assert clip.source == "llm"
    assert 15 <= clip.duration <= 60


def test_parse_invalid_json_returns_empty():
    assert parse_candidates("not json at all", [Window(0, 0, 45, "text")]) == []


def test_missing_llm_window_is_filled_with_heuristic():
    windows = [Window(0, 0, 45, "Stop doing this. Nobody tells you the truth."), Window(1, 30, 75, "More")]
    raw = '{"segments":[{"id":0,"hook":80,"emotion":50,"quotability":50,"retention":50,"shareability":50,"overall":60,"best_start":0,"best_end":30}]}'
    parsed = parse_candidates(raw, windows)
    filled = _fill_missing(parsed, windows)
    assert len(filled) == 2
    assert any(item.source == "heuristic" for item in filled)


def test_crop_plan_landscape_is_vertical():
    media = MediaInfo(path="x.mp4", duration=100, width=1920, height=1080)
    plan = plan_crop(media, 0, 30)
    assert "1080:1920" in plan.filter_prefix
    assert "scale=-2:1920" in plan.filter_prefix


def test_crop_plan_portrait_source_scales_width():
    media = MediaInfo(path="x.mp4", duration=100, width=720, height=1600)
    plan = plan_crop(media, 0, 30)
    assert "scale=1080:-2" in plan.filter_prefix


def test_x_expression_is_a_safe_piecewise_curve():
    centers = [(0, 0.2), (1, 0.5), (2, 0.8)]
    expr = build_x_expression(centers, scaled_width=3413, max_x=2333, duration=3)
    assert expr.startswith("if(lt(t,")
    assert "nan" not in expr.lower()
    assert "min(2333" in expr


def test_x_expression_handles_zero_crop_room():
    assert build_x_expression([(0, 0.5)], 1080, 0, 30) == "0"
