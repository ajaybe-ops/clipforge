"""Celery tasks: transcribe → detect → render (per clip) → thumbnails → deliver.

Every stage writes progress, a job row, and an event. The web UI consumes the
events over SSE, so the user sees "Transcribing 45%" and "Rendering 3/8" live.
"""

from __future__ import annotations

import time
import uuid
from datetime import datetime
from pathlib import Path

from celery import Task
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .celery_app import celery_app
from .compat import UTC
from .config import settings
from .db import session_scope
from .ffmpeg_utils import probe
from .logging import get_logger
from .models import Clip, Event, Job, Project, Thumbnail
from .pipeline.deliver import fire_webhooks
from .pipeline.detect import detect_moments
from .pipeline.ingest import ingest
from .pipeline.render import render_clip as render_media_clip
from .pipeline.thumbs import make_thumbnails
from .pipeline.transcribe import transcribe, transcript_stats
from .schemas import Transcript
from .storage import project_key, upload_file

log = get_logger(__name__)


def _now() -> datetime:
    return datetime.now(UTC)


def _uuid(value: str) -> uuid.UUID:
    return uuid.UUID(str(value))


def _event(
    db: Session,
    project_id: uuid.UUID,
    event_type: str,
    message: str,
    payload: dict | None = None,
    clip_id: uuid.UUID | None = None,
) -> None:
    db.add(
        Event(
            project_id=project_id,
            clip_id=clip_id,
            type=event_type,
            message=message,
            payload=payload or {},
        )
    )


def _job(db: Session, project_id: uuid.UUID, job_type: str, clip_id: uuid.UUID | None = None) -> Job:
    job = Job(
        project_id=project_id,
        clip_id=clip_id,
        type=job_type,
        status="running",
        started_at=_now(),
        progress=0,
    )
    db.add(job)
    db.flush()
    return job


class ProgressReporter:
    """Throttled DB progress updates — chatty enough for a smooth UI, quiet enough for Postgres."""

    def __init__(
        self,
        db: Session,
        project: Project,
        job: Job | None,
        stage: str,
        base: int,
        span: int,
    ):
        self.db = db
        self.project = project
        self.job = job
        self.stage = stage
        self.base = base
        self.span = span
        self.last = -1
        self.last_commit = 0.0

    def __call__(self, fraction: float, message: str | None = None) -> None:
        value = max(0, min(100, self.base + int(max(0.0, min(1.0, fraction)) * self.span)))
        if value == self.last:
            return
        self.last = value
        self.project.progress = value
        self.project.stage = self.stage
        if self.job:
            self.job.progress = value
            if message:
                self.job.message = message[:240]
        now = time.monotonic()
        if now - self.last_commit > 0.9 or value >= 100:
            try:
                self.db.commit()
                self.last_commit = now
            except Exception:
                self.db.rollback()


def _fail(db: Session, project: Project, job: Job | None, exc: Exception) -> None:
    message = str(exc)[:1800]
    log.exception("pipeline failure: %s", message)
    project.status = "failed"
    # Keep the stage where the pipeline actually died (ingesting, transcribing,
    # rendering...) so the bay can fail the right step instead of guessing.
    if not project.stage or project.stage == "queued":
        project.stage = "ingesting"
    project.error = message
    if job:
        job.status = "failed"
        job.error = message
        job.finished_at = _now()
    _event(
        db,
        project.id,
        "project.failed",
        f"Job failed: {message[:200]}",
        {"error": message},
    )
    try:
        db.commit()
        fire_webhooks(db, project, "project.failed", {"error": message})
    except Exception:
        db.rollback()


def _finalize_project(db: Session, project: Project) -> tuple[bool, dict | None]:
    """Set the aggregate state once every clip has settled. Safe to call often."""
    ready_count = db.scalar(
        select(func.count()).select_from(Clip).where(
            Clip.project_id == project.id, Clip.status == "ready"
        )
    ) or 0
    total_count = db.scalar(
        select(func.count()).select_from(Clip).where(Clip.project_id == project.id)
    ) or 0
    remaining = db.scalar(
        select(func.count()).select_from(Clip).where(
            Clip.project_id == project.id, Clip.status.in_(["pending", "rendering"])
        )
    ) or 0
    failed_count = db.scalar(
        select(func.count()).select_from(Clip).where(
            Clip.project_id == project.id, Clip.status == "failed"
        )
    ) or 0
    project.progress = min(99, 52 + int(46 * ready_count / max(1, total_count)))
    if remaining > 0:
        return False, None
    if ready_count == 0:
        project.status = "failed"
        project.stage = "rendering"
        project.error = "Every clip failed to render."
        _event(db, project.id, "project.failed", "All clips failed to render.")
        return False, None
    project.status = "ready"
    project.stage = "done"
    project.progress = 100
    project.error = None
    _event(
        db,
        project.id,
        "project.ready",
        f"{ready_count} clips ready to post",
        {"ready": ready_count, "failed": failed_count, "total": total_count},
    )
    return True, {
        "ready": ready_count,
        "failed": failed_count,
        "total": total_count,
    }


def _fail_clip(
    db: Session, project: Project, job: Job, clip: Clip, exc: Exception
) -> tuple[bool, dict | None]:
    message = str(exc)[:1800]
    log.exception("clip %s failed: %s", clip.id, message)
    clip.status = "failed"
    clip.error = message
    job.status = "failed"
    job.error = message
    job.finished_at = _now()
    _event(
        db,
        project.id,
        "clip.failed",
        f"Clip {clip.rank} failed: {message[:160]}",
        {"clip_id": str(clip.id), "rank": clip.rank, "error": message},
        clip_id=clip.id,
    )
    ready, payload = _finalize_project(db, project)
    try:
        db.commit()
    except Exception:
        db.rollback()
    return ready, payload


# ─────────────────────────────────────────────────────────────
# Stage 1+2: ingest + transcribe
# ─────────────────────────────────────────────────────────────
@celery_app.task(bind=True, name="clipforge.transcribe")
def transcribe_project(self: Task, project_id: str) -> str:
    with session_scope() as db:
        project = db.get(Project, _uuid(project_id))
        if project is None:
            log.warning("project %s vanished", project_id)
            return "missing"
        job = _job(db, project.id, "transcribe")
        try:
            project.status = "processing"
            project.stage = "ingesting"
            project.progress = 1
            project.error = None
            _event(db, project.id, "stage.started", "Ingesting source")
            db.commit()

            workdir = settings.project_dir(str(project.id))
            if project.source_key:
                media = ingest("", workdir, s3_key=project.source_key)
            elif project.source_path and Path(project.source_path).exists():
                media = ingest(project.source_path, workdir)
            else:
                media = ingest(project.source_url or "", workdir)

            project.source_path = media.path
            project.duration_seconds = media.duration
            project.width = media.width
            project.height = media.height
            project.fps = media.fps
            project.stage = "transcribing"
            project.progress = 5
            db.commit()
            _event(
                db,
                project.id,
                "media.ready",
                f"Source ready · {media.duration / 60:.0f} min",
                {"duration": media.duration, "width": media.width, "height": media.height},
            )

            reporter = ProgressReporter(db, project, job, "transcribing", 5, 33)
            transcript = transcribe(media, workdir, progress=reporter)
            project.transcript = transcript.model_dump(mode="json")
            project.language = transcript.language
            project.stage = "transcribed"
            project.progress = 40
            job.status = "succeeded"
            job.progress = 100
            job.finished_at = _now()
            stats = transcript_stats(transcript)
            _event(
                db,
                project.id,
                "transcript.ready",
                f"Transcribed {stats['words']} words",
                stats,
            )
            db.commit()
            log.info("project %s transcribed", project_id)
        except Exception as exc:
            _fail(db, project, job, exc)
            return "failed"

    detect_project.delay(project_id)
    return "transcribed"


# ─────────────────────────────────────────────────────────────
# Stage 3: viral detection
# ─────────────────────────────────────────────────────────────
@celery_app.task(bind=True, name="clipforge.detect")
def detect_project(self: Task, project_id: str) -> str:
    clip_ids: list[str] = []
    with session_scope() as db:
        project = db.get(Project, _uuid(project_id))
        if project is None:
            return "missing"
        job = _job(db, project.id, "detect")
        try:
            if not project.transcript:
                raise RuntimeError("Project has no transcript to analyze.")
            transcript = Transcript.model_validate(project.transcript)
            if not project.source_path or not Path(project.source_path).exists():
                raise RuntimeError("Source file is missing; re-ingest the project.")
            media = probe(project.source_path)

            project.stage = "detecting"
            project.progress = 42
            db.commit()
            _event(db, project.id, "stage.started", "Detecting viral moments")
            reporter = ProgressReporter(db, project, job, "detecting", 42, 10)
            candidates = detect_moments(
                transcript,
                media.duration,
                media_path=media.path,
                progress=reporter,
            )
            if not candidates:
                raise RuntimeError("No clip candidates passed the quality threshold.")

            db.execute(delete(Clip).where(Clip.project_id == project.id))
            db.flush()
            for rank, candidate in enumerate(candidates, start=1):
                clip = Clip(
                    project_id=project.id,
                    rank=rank,
                    title=candidate.title,
                    hook_line=candidate.hook_line,
                    transcript_text=candidate.text,
                    start_seconds=candidate.start,
                    end_seconds=candidate.end,
                    duration_seconds=candidate.duration,
                    virality_score=int(round(candidate.overall)),
                    scores={
                        **candidate.score.model_dump(),
                        "overall": candidate.overall,
                        "source": candidate.source,
                    },
                    reasoning=candidate.reasoning,
                    status="pending",
                    caption_style=settings.default_caption_style,
                    export_preset="tiktok",
                )
                db.add(clip)
                db.flush()
                clip_ids.append(str(clip.id))

            project.stage = "rendering"
            project.progress = 52
            job.status = "succeeded"
            job.progress = 100
            job.message = f"Found {len(candidates)} moments"
            job.finished_at = _now()
            _event(
                db,
                project.id,
                "clips.detected",
                f"Found {len(candidates)} viral moments",
                {
                    "count": len(candidates),
                    "clips": [
                        {
                            "rank": c_rank + 1,
                            "title": cand.title,
                            "score": cand.overall,
                        }
                        for c_rank, cand in enumerate(candidates)
                    ],
                },
            )
            db.commit()
            log.info("project %s detected %s clips", project_id, len(candidates))
        except Exception as exc:
            _fail(db, project, job, exc)
            return "failed"

    for clip_id in clip_ids:
        render_clip.delay(clip_id)
    return "detected"


# ─────────────────────────────────────────────────────────────
# Stage 4+5: render + thumbnails + deliver
# ─────────────────────────────────────────────────────────────
@celery_app.task(bind=True, name="clipforge.render")
def render_clip(self: Task, clip_id: str) -> str:
    webhook_payload: dict | None = None
    ready = False
    project_uuid: uuid.UUID | None = None
    with session_scope() as db:
        clip = db.get(Clip, _uuid(clip_id))
        if clip is None:
            return "missing"
        project = db.get(Project, clip.project_id)
        if project is None:
            return "missing"
        project_uuid = project.id
        job = _job(db, project.id, "render", clip.id)
        try:
            if not project.transcript:
                raise RuntimeError("Missing transcript")
            transcript = Transcript.model_validate(project.transcript)
            if not project.source_path or not Path(project.source_path).exists():
                raise RuntimeError("Source file missing")
            media = probe(project.source_path)
            clip.status = "rendering"
            clip.error = None
            project.stage = "rendering"
            db.commit()
            _event(
                db,
                project.id,
                "clip.rendering",
                f"Rendering clip {clip.rank}: {clip.title}",
                {"clip_id": str(clip.id), "rank": clip.rank},
                clip_id=clip.id,
            )

            workdir = settings.project_dir(str(project.id)) / "renders" / str(clip.id)
            workdir.mkdir(parents=True, exist_ok=True)
            reporter = ProgressReporter(db, project, job, "rendering", 52, 30)
            from .schemas import Candidate, ScoreBreakdown

            scores = clip.scores or {}
            candidate = Candidate(
                start=clip.start_seconds,
                end=clip.end_seconds,
                text=clip.transcript_text,
                hook_line=clip.hook_line,
                title=clip.title,
                overall=float(clip.virality_score),
                score=ScoreBreakdown(
                    hook=float(scores.get("hook", 0)),
                    emotion=float(scores.get("emotion", 0)),
                    quotability=float(scores.get("quotability", 0)),
                    retention=float(scores.get("retention", 0)),
                    shareability=float(scores.get("shareability", 0)),
                ),
                reasoning=clip.reasoning,
                source="llm" if scores.get("source") == "llm" else "heuristic",
            )
            render = render_media_clip(
                media,
                transcript,
                candidate,
                clip_id=str(clip.id),
                workdir=workdir,
                style=clip.caption_style or settings.default_caption_style,
                export_preset=clip.export_preset or "tiktok",
                progress=reporter,
            )

            video_key = project_key(str(project.id), "clips", f"{clip.rank:02d}.mp4")
            upload_file(render.video_path, video_key, "video/mp4")
            clip.render_key = video_key
            clip.render_ms = render.render_ms

            thumb_reporter = ProgressReporter(db, project, job, "thumbnailing", 84, 12)
            try:
                artifacts = make_thumbnails(
                    media,
                    clip.start_seconds,
                    clip.end_seconds,
                    clip.hook_line,
                    int(clip.virality_score),
                    str(clip.id),
                    workdir,
                    progress=thumb_reporter,
                )
            except Exception as exc:
                log.warning("thumbnail generation failed for %s: %s", clip.id, exc)
                artifacts = []

            db.execute(delete(Thumbnail).where(Thumbnail.clip_id == clip.id))
            thumb_keys: list[str] = []
            thumb_rows: list[dict] = []
            for artifact in artifacts:
                key = project_key(
                    str(project.id), "thumbnails", f"{clip.rank:02d}-{artifact.variant + 1}.jpg"
                )
                upload_file(artifact.path, key, "image/jpeg")
                thumb_keys.append(key)
                db.add(
                    Thumbnail(
                        clip_id=clip.id,
                        variant=artifact.variant,
                        storage_key=key,
                        prompt=artifact.prompt,
                        overlay_text=artifact.overlay_text,
                        provider=artifact.provider,
                    )
                )
                thumb_rows.append({"variant": artifact.variant, "key": key})

            clip.thumbnail_keys = thumb_keys
            clip.status = "ready"
            clip.error = None
            job.status = "succeeded"
            job.progress = 100
            job.finished_at = _now()
            project.stage = "rendering"
            db.flush()

            _event(
                db,
                project.id,
                "clip.ready",
                f"Clip {clip.rank} ready · {clip.virality_score}/100",
                {
                    "clip_id": str(clip.id),
                    "rank": clip.rank,
                    "title": clip.title,
                    "score": clip.virality_score,
                    "video_key": video_key,
                    "thumbnail_keys": thumb_keys,
                },
                clip_id=clip.id,
            )

            ready_count = db.scalar(
                select(func.count()).select_from(Clip).where(
                    Clip.project_id == project.id, Clip.status == "ready"
                )
            ) or 0
            total_count = db.scalar(
                select(func.count()).select_from(Clip).where(Clip.project_id == project.id)
            ) or 0
            ready, webhook_payload = _finalize_project(db, project)
            if webhook_payload is not None:
                webhook_payload["top_score"] = clip.virality_score
            db.commit()
            log.info("clip %s ready (%s/%s)", clip.id, ready_count, total_count)
        except Exception as exc:
            ready, webhook_payload = _fail_clip(db, project, job, clip, exc)

    if ready and webhook_payload is not None and project_uuid is not None:
        try:
            with session_scope() as db:
                project = db.get(Project, project_uuid)
                if project:
                    fire_webhooks(db, project, "project.ready", webhook_payload)
        except Exception as exc:
            log.warning("project.ready webhook failed: %s", exc)
    return "ready" if ready else "rendered"
