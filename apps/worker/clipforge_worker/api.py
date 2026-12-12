"""FastAPI control plane. The Next.js app proxies job creation here.

Heavy work always runs in Celery; these endpoints stay fast and stateless.
"""

from __future__ import annotations

import secrets
import shutil
import threading
import uuid
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select

from .celery_app import celery_app
from .config import settings
from .db import engine
from .logging import configure_logging, get_logger
from .models import Clip, Project
from .ratelimit import rate_limited
from .storage import ensure_bucket

configure_logging()
log = get_logger(__name__)

def recover_interrupted_jobs() -> int:
    """Fail jobs that were running when the previous worker died.

    In eager mode the task lives inside the web/worker process, so a restart
    kills it without writing a final state. Leaving those rows "running" makes
    the UI show a permanent spinner. On startup this process owns no tasks, so
    every ``running`` row is orphaned by definition here.
    """
    from sqlalchemy import text

    from .db import SessionLocal

    message = "Interrupted by a worker restart. Re-run this project to finish."
    try:
        with SessionLocal() as db:
            project_ids = (
                db.execute(
                    text(
                        """
                        UPDATE jobs
                           SET status = 'failed',
                               error = COALESCE(error, :message),
                               finished_at = now()
                         WHERE status = 'running'
                        RETURNING project_id
                        """
                    ),
                    {"message": message},
                )
                .scalars()
                .all()
            )
            for project_id in set(project_ids):
                db.execute(
                    text(
                        """
                        UPDATE projects
                           SET status = 'failed',
                               error = COALESCE(error, :message),
                               updated_at = now()
                         WHERE id = :project_id
                           AND status IN ('processing', 'queued')
                        """
                    ),
                    {"message": message, "project_id": project_id},
                )
            db.commit()
    except Exception as exc:  # noqa: BLE001  (a recovery miss must not stop startup)
        log.warning("could not recover interrupted jobs: %s", exc)
        return 0
    if project_ids:
        log.warning("marked %s interrupted job(s) as failed", len(project_ids))
    return len(project_ids)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    recover_interrupted_jobs()
    yield


app = FastAPI(
    title="ClipForge Worker API",
    version="0.1.0",
    description="Self-hosted media pipeline control plane. No cloud calls.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    # Health and capability probes are intentionally exempt.
    if request.url.path not in ("/health", "/capabilities"):
        client = request.client.host if request.client else "unknown"
        if rate_limited(client):
            return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded"})
    return await call_next(request)


def require_token(authorization: Annotated[str | None, Header()] = None) -> None:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    if not secrets.compare_digest(token, settings.worker_api_token):
        raise HTTPException(status_code=403, detail="Invalid worker token")


class ProcessRequest(BaseModel):
    project_id: str


class ClipRenderRequest(BaseModel):
    caption_style: str | None = None
    export_preset: str | None = None


class EnqueueResponse(BaseModel):
    queued: bool
    task: str
    id: str | None = None
    message: str = ""


def _dispatch(task_name: str, *args: str) -> EnqueueResponse:
    """Queue via Redis in Docker, or run inline in a thread for local mode.

    Celery's `send_task` deliberately bypasses `task_always_eager`, so eager
    mode must call the registered task's `.run()` directly. A daemon thread
    keeps the HTTP request fast while the whole chain (transcribe → detect →
    render) runs in-process.
    """
    if settings.task_always_eager:
        from . import tasks

        functions = {
            "clipforge.transcribe": tasks.transcribe_project,
            "clipforge.render": tasks.render_clip,
        }
        function = functions.get(task_name)
        if function is None:
            raise RuntimeError(f"Unknown eager task: {task_name}")
        thread = threading.Thread(
            target=function.run,
            args=tuple(args),
            daemon=True,
            name=f"clipforge-{task_name}",
        )
        thread.start()
        return EnqueueResponse(
            queued=True,
            task=task_name,
            message="Running in-process (local mode)",
        )
    result = celery_app.send_task(task_name, args=list(args))
    return EnqueueResponse(queued=True, task=task_name, id=result.id)


def _transcription_info() -> dict:
    from .pipeline.transcribe import _vosk_model_path

    requested = settings.transcribe_backend
    try:
        import faster_whisper  # noqa: F401

        whisper_installed = True
    except Exception:
        whisper_installed = False
    try:
        import vosk  # noqa: F401

        vosk_installed = True
    except Exception:
        vosk_installed = False
    model_path = _vosk_model_path()
    if requested in ("whisper", "faster-whisper", "faster_whisper"):
        backend = "whisper" if whisper_installed else "unavailable"
    elif requested == "vosk":
        backend = "vosk" if vosk_installed and model_path else "unavailable"
    elif whisper_installed:
        backend = "whisper"
    elif vosk_installed and model_path:
        backend = "vosk"
    else:
        backend = "unavailable"
    model = settings.whisper_model if backend == "whisper" else (model_path.name if model_path else "")
    return {
        "backend": backend,
        "requested": requested,
        "model": model,
        "whisper_installed": whisper_installed,
        "vosk_installed": vosk_installed,
        "vosk_model": model_path.name if model_path else None,
    }


@app.get("/health")
def health() -> dict:
    components: dict[str, str] = {}
    ok = True
    try:
        with engine.connect() as connection:
            connection.exec_driver_sql("SELECT 1")
        components["database"] = "ok"
    except Exception as exc:
        components["database"] = f"error: {exc}"
        ok = False
    if settings.task_always_eager:
        components["redis"] = "not required (eager tasks)"
    else:
        try:
            import redis

            redis.Redis.from_url(settings.redis_url, socket_timeout=2).ping()
            components["redis"] = "ok"
        except Exception as exc:
            components["redis"] = f"error: {exc}"
            ok = False
    components["ffmpeg"] = "ok" if shutil.which(settings.ffmpeg_bin) else "missing"
    if components["ffmpeg"] != "ok":
        ok = False
    components["storage"] = settings.storage_backend
    components["transcription"] = _transcription_info()["backend"]
    return {
        "status": "ok" if ok else "degraded",
        "mode": "local" if settings.task_always_eager else "docker",
        "components": components,
        "version": "0.1.0",
    }


@app.get("/capabilities")
def capabilities() -> dict:
    from .config import _cuda_available

    ollama_ok = False
    ollama_models: list[str] = []
    if settings.llm_backend == "ollama":
        try:
            response = httpx.get(f"{settings.ollama_url.rstrip('/')}/api/tags", timeout=2.5)
            if response.status_code == 200:
                ollama_ok = True
                ollama_models = [model.get("name", "") for model in response.json().get("models", [])]
        except Exception:
            pass
    comfy_ok = False
    if settings.thumbnail_provider == "comfyui":
        try:
            response = httpx.get(f"{settings.comfyui_url.rstrip('/')}/system_stats", timeout=2.0)
            comfy_ok = response.status_code == 200
        except Exception:
            pass
    transcription = _transcription_info()
    return {
        "mode": "local" if settings.task_always_eager else "docker",
        "ffmpeg": bool(shutil.which(settings.ffmpeg_bin)),
        "cuda": _cuda_available(),
        "transcription": transcription,
        # Kept for older clients: mirrors the active transcriber.
        "whisper": {
            "installed": transcription["whisper_installed"],
            "model": transcription["model"],
        },
        "llm": {
            "backend": settings.llm_backend,
            "model": settings.ollama_model,
            "ollama_reachable": ollama_ok,
            "models": ollama_models,
        },
        "thumbnails": {
            "provider": settings.thumbnail_provider,
            "comfyui_reachable": comfy_ok,
        },
        "storage": {
            "backend": settings.storage_backend,
            "public_base_url": settings.public_base_url,
        },
        "reframe": settings.reframe_mode,
        "encoder": settings.resolved_encoder(),
        "limits": {"max_source_seconds": settings.max_source_duration_seconds},
    }


@app.post("/jobs/process", response_model=EnqueueResponse, dependencies=[Depends(require_token)])
def enqueue_process(payload: ProcessRequest) -> EnqueueResponse:
    try:
        project_id = uuid.UUID(payload.project_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project id") from None
    from .db import SessionLocal

    with SessionLocal() as db:
        project = db.get(Project, project_id)
        if project is None:
            raise HTTPException(status_code=404, detail="Project not found")
        if project.status == "processing":
            raise HTTPException(status_code=409, detail="Project is already processing")
        project.status = "queued"
        project.stage = "queued"
        project.progress = 0
        project.error = None
        db.commit()
    try:
        ensure_bucket()
        return _dispatch("clipforge.transcribe", payload.project_id)
    except Exception as exc:
        log.error("failed to enqueue project %s: %s", payload.project_id, exc)
        raise HTTPException(status_code=503, detail=f"Queue unavailable: {exc}") from exc


@app.post(
    "/jobs/clip/{clip_id}/render",
    response_model=EnqueueResponse,
    dependencies=[Depends(require_token)],
)
def enqueue_clip_render(clip_id: str, payload: ClipRenderRequest) -> EnqueueResponse:
    try:
        identifier = uuid.UUID(clip_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid clip id") from None
    from .db import SessionLocal

    with SessionLocal() as db:
        clip = db.get(Clip, identifier)
        if clip is None:
            raise HTTPException(status_code=404, detail="Clip not found")
        if payload.caption_style:
            clip.caption_style = payload.caption_style
        if payload.export_preset:
            clip.export_preset = payload.export_preset
        clip.status = "pending"
        clip.error = None
        db.commit()
    try:
        return _dispatch("clipforge.render", clip_id)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Queue unavailable: {exc}") from exc


@app.post(
    "/jobs/project/{project_id}/retry",
    response_model=EnqueueResponse,
    dependencies=[Depends(require_token)],
)
def retry_project(project_id: str) -> EnqueueResponse:
    try:
        identifier = uuid.UUID(project_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project id") from None
    from .db import SessionLocal

    with SessionLocal() as db:
        project = db.get(Project, identifier)
        if project is None:
            raise HTTPException(status_code=404, detail="Project not found")
        project.status = "queued"
        project.stage = "queued"
        project.progress = 0
        project.error = None
        project.transcript = None
        db.commit()
    try:
        return _dispatch("clipforge.transcribe", project_id)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Queue unavailable: {exc}") from exc


@app.get("/jobs/{task_id}")
def task_status(task_id: str) -> dict:
    if settings.task_always_eager:
        return {"id": task_id, "state": "IN-PROCESS", "ready": False, "result": None}
    result = celery_app.AsyncResult(task_id)
    return {
        "id": task_id,
        "state": result.state,
        "ready": result.ready(),
        "result": result.result if result.ready() else None,
    }


@app.get("/projects/{project_id}/events")
def project_events(project_id: str, limit: int = 100) -> dict:
    """Debug endpoint. The web app streams these over its own SSE route."""
    from .db import SessionLocal
    from .models import Event

    try:
        identifier = uuid.UUID(project_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid project id") from None
    with SessionLocal() as db:
        rows = (
            db.execute(
                select(Event)
                .where(Event.project_id == identifier)
                .order_by(Event.id.desc())
                .limit(min(500, limit))
            )
            .scalars()
            .all()
        )
        return {
            "events": [
                {
                    "id": row.id,
                    "type": row.type,
                    "message": row.message,
                    "payload": row.payload,
                    "clipId": str(row.clip_id) if row.clip_id else None,
                    "createdAt": row.created_at.isoformat(),
                }
                for row in rows
            ]
        }
