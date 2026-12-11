"""Celery application. Redis is the only broker/backend (free + self-hosted)."""

from __future__ import annotations

from celery import Celery

from .config import settings

celery_app = Celery(
    "clipforge",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["clipforge_worker.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=False,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    result_expires=3600,
    task_soft_time_limit=60 * 60 * 3,
    task_time_limit=60 * 60 * 4,
    # Docker-free mode: execute tasks inline (no Redis). The API still hands
    # them to a background thread so HTTP requests stay fast.
    task_always_eager=settings.task_always_eager,
    task_eager_propagates=False,
    # Never touch Redis to persist eager results; local mode has no broker.
    task_store_eager_result=False,
)
