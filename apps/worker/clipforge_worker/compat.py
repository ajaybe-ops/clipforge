"""Small runtime compatibility shims.

ClipForge targets Python 3.11+, but the Docker-free Windows path is often run on
Python 3.10, where `datetime.UTC` does not exist yet. Keep the fallback in one
place so every module can import the same name.
"""

from __future__ import annotations

from datetime import timezone

try:  # Python 3.11+
    from datetime import UTC  # type: ignore[attr-defined]
except ImportError:  # pragma: no cover - Python 3.10
    UTC = timezone.utc  # noqa: UP017
