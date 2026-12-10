#!/usr/bin/env python
"""Seed two demo projects so the web UI has something to show.

The fixture data lives in ``scripts/seed_demo.sql`` so the same seed works from
Python (Docker, CI) and from ``psql`` (local installs) without duplication.

This is metadata-only: it does not create media, upload anything to MinIO, or
touch Redis. Clips are marked ready with no render key so the dashboard can be
explored without a worker. Real runs replace them.

Usage:
    python scripts/seed_demo.py
    DATABASE_URL=postgresql://... python scripts/seed_demo.py

Requires the worker dependencies (psycopg 3). Safe to run repeatedly.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

SQL_PATH = Path(__file__).with_name("seed_demo.sql")
DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://clipforge:clipforge@localhost:5432/clipforge"
)


def main() -> int:
    try:
        import psycopg
    except ImportError:
        print(
            "psycopg is required. Run `pip install -e apps/worker[dev]` first, "
            "or apply the seed with psql:\n"
            f'  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f {SQL_PATH.as_posix()}',
            file=sys.stderr,
        )
        return 2

    sql = SQL_PATH.read_text(encoding="utf-8")

    try:
        with psycopg.connect(DATABASE_URL) as connection:
            with connection.cursor() as cursor:
                cursor.execute(sql)
            connection.commit()
    except Exception as exc:  # pragma: no cover - CLI convenience
        print(f"✗ Could not seed the database: {exc}", file=sys.stderr)
        print("  Is Postgres running and migrated?", file=sys.stderr)
        return 1

    print("✓ Demo data seeded")
    print("  Ready project:   http://localhost:3000/projects/00000000-0000-4000-8000-000000000101")
    print("  Running project: http://localhost:3000/projects/00000000-0000-4000-8000-000000000102")
    print("  These rows are metadata-only; rendered media appears after a real run.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
