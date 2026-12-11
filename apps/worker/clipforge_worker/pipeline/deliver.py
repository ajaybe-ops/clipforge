"""Outbound webhooks with HMAC signatures (Zapier / n8n / your own service)."""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..compat import UTC
from ..config import settings
from ..logging import get_logger
from ..models import Project, Webhook

log = get_logger(__name__)


def fire_webhooks(db: Session, project: Project, event: str, data: dict) -> None:
    hooks = (
        db.execute(
            select(Webhook).where(
                Webhook.user_id == project.user_id,
                Webhook.active.is_(True),
            )
        )
        .scalars()
        .all()
    )
    if not hooks:
        return
    body = {
        "event": event,
        "project_id": str(project.id),
        "data": data,
        "timestamp": datetime.now(UTC).isoformat(),
    }
    raw = json.dumps(body, separators=(",", ":"), default=str).encode()
    for hook in hooks:
        if hook.events and event not in hook.events:
            continue
        signature = hmac.new(hook.secret.encode(), raw, hashlib.sha256).hexdigest()
        try:
            response = httpx.post(
                hook.url,
                content=raw,
                headers={
                    "Content-Type": "application/json",
                    "X-ClipForge-Event": event,
                    "X-ClipForge-Signature": f"sha256={signature}",
                },
                timeout=settings.webhook_timeout_seconds,
            )
            log.info("webhook %s -> %s (%s)", event, hook.url, response.status_code)
        except Exception as exc:
            log.warning("webhook %s to %s failed: %s", event, hook.url, exc)
