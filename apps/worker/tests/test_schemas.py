from clipforge_worker.schemas import (
    Candidate,
    ScoreBreakdown,
    Word,
    join_words,
    make_hook_line,
    make_title,
)


def test_weighted_overall_matches_spec():
    scores = ScoreBreakdown(
        hook=90, emotion=60, quotability=70, retention=80, shareability=50
    )
    expected = 90 * 0.28 + 60 * 0.18 + 70 * 0.18 + 80 * 0.20 + 50 * 0.16
    assert scores.overall() == round(expected, 1)


def test_scores_are_clamped():
    scores = ScoreBreakdown(hook=140, emotion=-20, quotability=50, retention=50, shareability=50)
    assert scores.hook == 100
    assert scores.emotion == 0


def test_candidate_fills_title_and_hook():
    candidate = Candidate(
        start=10,
        end=45,
        text="Nobody tells you this about growing on YouTube. The first ten videos fail.",
        score=ScoreBreakdown(hook=80, emotion=60, quotability=70, retention=65, shareability=55),
    )
    assert candidate.title
    assert candidate.hook_line.startswith("Nobody tells you")
    assert candidate.overall > 0
    assert candidate.duration == 35


def test_join_words_handles_punctuation():
    assert join_words(["hello", ",", "world", "!"]) == "hello, world!"
    assert join_words(["it's", "fine"]) == "it's fine"


def test_hook_line_and_title_are_bounded():
    text = "word " * 120
    hook = make_hook_line(text)
    title = make_title(hook)
    assert len(hook) <= 91
    assert len(title) <= 61


def test_word_end_never_precedes_start():
    word = Word(word="hello", start=5.0, end=4.0)
    assert word.end == 5.0
