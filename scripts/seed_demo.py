#!/usr/bin/env python
"""Seed two demo projects so the web UI has something to show.

This is metadata-only: it does not create media, upload anything to MinIO, or
touch Redis. Clips are intentionally marked ready with no render_key so the
dashboard can be designed without a GPU. Real runs replace them.

Usage:
    python scripts/seed_demo.py
    DATABASE_URL=postgresql://... python scripts/seed_demo.py

Requires the worker dependencies (psycopg 3). Safe to run repeatedly.
"""

from __future__ import annotations

import json
import os
import sys
from uuid import UUID

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://clipforge:clipforge@localhost:5432/clipforge"
)
GUEST_ID = UUID("00000000-0000-0000-0000-000000000001")
READY_PROJECT = UUID("00000000-0000-0000-0000-000000000101")
RUNNING_PROJECT = UUID("00000000-0000-0000-0000-000000000102")
CLIP_IDS = [
    UUID("00000000-0000-0000-0000-000000000201"),
    UUID("00000000-0000-0000-0000-000000000202"),
    UUID("00000000-0000-0000-0000-000000000203"),
]

SCORES = {
    "hook": 94,
    "emotion": 81,
    "quotability": 88,
    "retention": 84,
    "shareability": 79,
    "overall": 86,
    "bestStart": 12.4,
    "bestEnd": 48.9,
}

CLIPS = [
    {
        "id": CLIP_IDS[0],
        "rank": 1,
        "title": "Stop posting clips without a hook",
        "hook_line": "Nobody tells you this, but the first three seconds decide everything.",
        "transcript": (
            "Stop posting clips without a hook. Nobody tells you this, but the first three "
            "seconds decide everything. I wasted two years and forty thousand dollars learning "
            "the hard way. The fix is embarrassingly simple: one specific promise, one open "
            "loop, and a payoff before second thirty."
        ),
        "start": 12.4,
        "end": 48.9,
        "score": 86,
        "scores": SCORES,
        "reasoning": "Strong cold open, a concrete number, and a promise resolved before 30s.",
    },
    {
        "id": CLIP_IDS[1],
        "rank": 2,
        "title": "Your viewer is one swipe away",
        "hook_line": "They are one swipe away from a thousand better videos.",
        "transcript": (
            "Your viewer does not care about your intro. They are one swipe away from a "
            "thousand better videos. So cut the warmup. Start on the argument. Start on the "
            "mistake. Start on the number that sounds impossible."
        ),
        "start": 49.2,
        "end": 72.8,
        "score": 81,
        "scores": {
            "hook": 88,
            "emotion": 74,
            "quotability": 92,
            "retention": 78,
            "shareability": 80,
            "overall": 81,
        },
        "reasoning": "Quotable line with a clear enemy (warmup) and three tactical commands.",
    },
    {
        "id": CLIP_IDS[2],
        "rank": 3,
        "title": "Make a promise you actually keep",
        "hook_line": "Then earn the next thirty seconds by making a promise you actually keep.",
        "transcript": (
            "Then earn the next thirty seconds by making a promise you actually keep. That is "
            "the whole game. Save this clip and test it on your next upload."
        ),
        "start": 73.1,
        "end": 95.6,
        "score": 74,
        "scores": {
            "hook": 71,
            "emotion": 69,
            "quotability": 86,
            "retention": 73,
            "shareability": 75,
            "overall": 74,
        },
        "reasoning": "Compact payoff and a direct save CTA, but a weaker opening line.",
    },
]


def main() -> int:
    try:
        import psycopg
    except ImportError:
        print(
            "psycopg is required. Run `pip install -e apps/worker[dev]` first.",
            file=sys.stderr,
        )
        return 2

    try:
        with psycopg.connect(DATABASE_URL) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO users (id, display_name, is_guest)
                    VALUES (%s, 'Guest Creator', true)
                    ON CONFLICT (id) DO NOTHING
                    """,
                    (GUEST_ID,),
                )

                # Cascades remove old clips, thumbnails and events.
                cursor.execute(
                    "DELETE FROM projects WHERE id IN (%s, %s)",
                    (READY_PROJECT, RUNNING_PROJECT),
                )

                cursor.execute(
                    """
                    INSERT INTO projects
                      (id, user_id, title, source_type, status, stage, progress,
                       duration_seconds, width, height, language, settings)
                    VALUES
                      (%s, %s, 'Demo · How to hook a viewer in 3 seconds', 'upload', 'ready',
                       'done', 100, 6120, 1920, 1080, 'en', %s::jsonb)
                    """,
                    (
                        READY_PROJECT,
                        GUEST_ID,
                        json.dumps({"demo": True, "seed": "ready"}),
                    ),
                )

                for clip in CLIPS:
                    cursor.execute(
                        """
                        INSERT INTO clips
                          (id, project_id, rank, title, hook_line, transcript_text,
                           start_seconds, end_seconds, duration_seconds, virality_score,
                           scores, reasoning, status, render_key, thumbnail_keys,
                           selected_thumbnail, caption_style, export_preset, render_ms)
                        VALUES
                          (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s,
                           'ready', NULL, '[]'::jsonb, 0, 'hormozi', 'tiktok', 9400)
                        """,
                        (
                            clip["id"],
                            READY_PROJECT,
                            clip["rank"],
                            clip["title"],
                            clip["hook_line"],
                            clip["transcript"],
                            clip["start"],
                            clip["end"],
                            round(clip["end"] - clip["start"], 2),
                            clip["score"],
                            json.dumps(clip["scores"]),
                            clip["reasoning"],
                        ),
                    )

                events = [
                    ("project.created", "Project created"),
                    ("ingest.completed", "Source probed · 1:42:00 · 1920×1080"),
                    ("transcribe.completed", "Transcript ready · 14,208 words"),
                    ("detect.completed", "8 candidates scored · best 86"),
                    ("render.completed", "3 clips rendered in 38.2s"),
                    ("thumbnails.completed", "9 thumbnail variants created"),
                    ("project.ready", "All clips ready"),
                ]
                for event_type, message in events:
                    cursor.execute(
                        """
                        INSERT INTO events (project_id, type, message, payload)
                        VALUES (%s, %s, %s, '{}'::jsonb)
                        """,
                        (READY_PROJECT, event_type, message),
                    )

                cursor.execute(
                    """
                    INSERT INTO projects
                      (id, user_id, title, source_type, status, stage, progress,
                       duration_seconds, width, height, language, settings)
                    VALUES
                      (%s, %s, 'Demo · YouTube import in progress', 'youtube', 'processing',
                       'rendering', 64, 3600, 1920, 1080, 'en', %s::jsonb)
                    """,
                    (
                        RUNNING_PROJECT,
                        GUEST_ID,
                        json.dumps(
                            {
                                "demo": True,
                                "seed": "running",
                                "sourceUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                            }
                        ),
                    ),
                )
                cursor.execute(
                    """
                    UPDATE projects SET source_url = %s WHERE id = %s
                    """,
                    ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", RUNNING_PROJECT),
                )

                for index, clip in enumerate(CLIPS[:2], start=1):
                    cursor.execute(
                        """
                        INSERT INTO clips
                          (id, project_id, rank, title, hook_line, transcript_text,
                           start_seconds, end_seconds, duration_seconds, virality_score,
                           scores, reasoning, status, caption_style, export_preset)
                        VALUES
                          (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s,
                           %s, 'hormozi', 'tiktok')
                        """,
                        (
                            UUID(f"00000000-0000-0000-0000-0000000003{index:02d}"),
                            RUNNING_PROJECT,
                            index,
                            clip["title"],
                            clip["hook_line"],
                            clip["transcript"],
                            clip["start"],
                            clip["end"],
                            round(clip["end"] - clip["start"], 2),
                            clip["score"],
                            json.dumps(clip["scores"]),
                            clip["reasoning"],
                            "ready" if index == 1 else "rendering",
                        ),
                    )

                cursor.execute(
                    """
                    INSERT INTO events (project_id, type, message, payload)
                    VALUES
                      (%s, 'transcribe.completed', 'Transcript ready · 8,914 words', '{}'::jsonb),
                      (%s, 'detect.completed', '6 candidates scored · best 86', '{}'::jsonb),
                      (%s, 'render.progress', 'Rendering clip 2/6', '{}'::jsonb)
                    """,
                    (RUNNING_PROJECT, RUNNING_PROJECT, RUNNING_PROJECT),
                )

            connection.commit()
    except Exception as exc:  # pragma: no cover - CLI convenience
        print(f"✗ Could not seed the database: {exc}", file=sys.stderr)
        print("  Is Postgres running and migrated?", file=sys.stderr)
        return 1

    print("✓ Demo data seeded")
    print(f"  Ready project:   {READY_PROJECT}")
    print(f"  Running project: {RUNNING_PROJECT}")
    print("  Open http://localhost:3000/studio")
    print("  These rows are metadata-only; rendered media appears after a real run.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
