import pytest

from clipforge_worker.pipeline.detect import (
    build_windows,
    overlap_ratio,
    select_candidates,
    snap_to_words,
    text_similarity,
)
from clipforge_worker.schemas import Candidate, ScoreBreakdown, Segment, Transcript, Word


def make_transcript(duration=300.0, step=0.45):
    words = []
    t = 0.0
    index = 0
    vocabulary = "stop nobody tells you the truth about money and failure here is the fix".split()
    while t < duration - 1:
        token = vocabulary[index % len(vocabulary)]
        words.append(Word(word=token, start=round(t, 2), end=round(t + step * 0.7, 2)))
        t += step
        index += 1
    segments = [
        Segment(
            text=" ".join(w.word for w in words[i : i + 40]),
            start=words[i].start,
            end=words[min(len(words) - 1, i + 39)].end,
            words=words[i : i + 40],
        )
        for i in range(0, len(words), 40)
    ]
    return Transcript(
        duration=duration,
        text=" ".join(w.word for w in words),
        words=words,
        segments=segments,
    )


def candidate(start, end, score=70):
    # Distinct tokens per candidate so the dedupe test exercises overlap, not text.
    text = (f"marker{int(start)} " * 20).strip()
    return Candidate(
        start=start,
        end=end,
        text=text,
        score=ScoreBreakdown(
            hook=score, emotion=score, quotability=score, retention=score, shareability=score
        ),
        overall=score,
    )


def test_windows_cover_the_timeline_with_overlap():
    transcript = make_transcript(300)
    windows = build_windows(transcript, window_seconds=45, overlap_seconds=15)
    assert len(windows) >= 8
    assert windows[0].start == 0
    assert windows[-1].end == pytest.approx(300, abs=0.1)
    for window in windows:
        assert window.text.strip()
        assert 10 < window.duration <= 46


def test_short_video_gets_a_single_window():
    transcript = make_transcript(30)
    windows = build_windows(transcript, window_seconds=45, overlap_seconds=15)
    assert len(windows) == 1
    assert windows[0].end == pytest.approx(30, abs=0.1)


def test_snap_to_words_moves_boundaries_to_speech():
    transcript = make_transcript(60)
    start, end = snap_to_words(10.13, 40.97, transcript.words, 60)
    starts = {round(w.start, 2) for w in transcript.words}
    ends = {round(w.end, 2) for w in transcript.words}
    assert round(start, 2) in starts
    assert round(end, 2) in ends


def test_selection_dedupes_overlapping_candidates():
    candidates = [
        candidate(0, 40, 91),
        candidate(2, 42, 88),
        candidate(60, 100, 80),
        candidate(62, 102, 75),
        candidate(120, 155, 70),
    ]
    selected = select_candidates(candidates, duration=180)
    assert len(selected) == 3
    assert selected[0].overall == 91
    for index, first in enumerate(selected):
        for second in selected[index + 1 :]:
            assert overlap_ratio(first, second) <= 0.52


def test_text_similarity_flags_duplicates():
    assert text_similarity("the quick brown fox", "the quick brown fox") == 1.0
    assert text_similarity("the quick brown fox", "entirely different words here") == 0.0


def test_target_count_scales_with_duration():
    candidates = [candidate(i * 61, i * 61 + 45, 60 + i) for i in range(100)]
    short = select_candidates(candidates[:10], duration=120)
    long = select_candidates(candidates, duration=3600)
    assert len(short) <= 4
    assert len(long) > len(short)
