"""Tiny process-local per-client rate limiter for the worker API.

The API runs as a single uvicorn process in Compose, so an in-memory sliding
window is enough. Set `API_RATE_LIMIT_PER_MINUTE=0` to disable it.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from .config import settings

_lock = Lock()
_hits: dict[str, deque[float]] = defaultdict(deque)


def rate_limited(client: str) -> bool:
    limit = settings.api_rate_limit_per_minute
    if limit <= 0:
        return False
    now = time.monotonic()
    cutoff = now - 60
    with _lock:
        hits = _hits[client]
        while hits and hits[0] < cutoff:
            hits.popleft()
        if len(hits) >= limit:
            return True
        hits.append(now)
    return False


def reset() -> None:
    with _lock:
        _hits.clear()
