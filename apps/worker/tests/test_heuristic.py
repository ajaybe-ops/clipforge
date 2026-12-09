from clipforge_worker.providers.heuristic import calibration_examples, score_text


def test_heuristic_calibration_beats_boring_transcript():
    hook, boring = calibration_examples()
    hook_scores, hook_reason = score_text(hook["text"], hook["duration"])
    boring_scores, boring_reason = score_text(boring["text"], boring["duration"])
    assert hook_scores.overall() > boring_scores.overall() + 10
    assert "hook" in hook_reason
    assert hook_reason != boring_reason


def test_heuristic_scores_stay_in_range():
    examples = calibration_examples()
    for example in examples:
        scores, _ = score_text(example["text"], example["duration"])
        for value in scores.model_dump().values():
            assert 0 <= value <= 100


def test_question_hook_scores_higher_than_flat_opening():
    question, _ = score_text(
        "Why do 90% of creators quit before video ten? Here is the truth nobody tells you.",
        25,
    )
    flat, _ = score_text(
        "The meeting will begin shortly and the agenda is on the table in the other room.",
        25,
    )
    assert question.hook > flat.hook


def test_slow_listless_speech_loses_retention():
    dense, _ = score_text(
        "Stop. This is the part nobody tells you. I lost everything, then I found the fix. "
        "Here is the crazy part: it took five minutes. The result changed my business.",
        22,
    )
    sparse, _ = score_text(
        "So. Um. We. Were. Talking. About. The. Agenda. And. The. Schedule. For. The. Meeting.",
        55,
    )
    assert dense.retention > sparse.retention
    assert dense.overall() > sparse.overall()
