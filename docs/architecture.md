# Architecture notes

This document goes one level below the README: state transitions, storage keys,
failure semantics and the seams you can replace.

## Runtime boundaries

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant W as Next.js
  participant M as MinIO
  participant A as FastAPI
  participant R as Redis
  participant C as Celery worker
  participant P as Postgres
  participant O as Ollama/FFmpeg

  B->>W: POST /api/projects (metadata)
  W->>P: INSERT project (draft)
  W->>M: presign PUT
  W-->>B: project + upload target
  B->>M: PUT video bytes
  B->>W: POST /api/projects/:id/start
  W->>M: HEAD object exists
  W->>A: POST /jobs/process (Bearer)
  A->>P: status=queued
  A->>R: send_task clipforge.transcribe
  W->>P: status=queued
  B->>W: GET /api/projects/:id/events (SSE)
  R->>C: deliver task
  C->>M: download source
  C->>O: whisper + scoring + FFmpeg
  C->>M: upload clips + thumbnails
  C->>P: progress, events, jobs
  W->>P: poll snapshot every 1.5s
  W-->>B: event: snapshot
```

The browser never holds the worker token, never proxies media through Next and
never talks to Celery.

## State machine

Project:

```text
draft → queued → processing → ready
                    └──────→ failed
```

Clip:

```text
pending → rendering → ready
              └─────→ failed
```

The worker owns these transitions. The web app only writes `queued` after a
successful enqueue, and resets a clip to `pending` when a re-render is queued.

`projects.stage` is finer-grained and drives the five-step UI:

```text
created → uploaded → queued → transcribing → transcribed →
detecting → rendering → thumbnailing → done
```

`failed` is a terminal stage. Unknown stages are tolerated by the UI
(`stageRank` returns `-1`).

## Celery task graph

```text
clipforge.transcribe(project_id)
        │  ingest + faster-whisper + diarization
        ▼
clipforge.detect(project_id)
        │  windows + LLM/heuristic scores + merge + scene snap
        │  creates N clip rows, all pending
        ▼
clipforge.render(clip_id)  × N   (one task per clip)
        │  reframe + ASS + FFmpeg + thumbnails + upload
        ▼
finalize project when no clip is pending/rendering
```

Key properties:

- Detection commits clip rows **before** enqueuing renders, so a worker crash
  cannot leave tasks pointing at missing rows.
- `render_clip` does not re-raise on media failure. It marks the clip failed and
  finalizes the project; retries are user-driven to avoid retry storms.
- A project becomes `ready` when at least one clip is ready and none are still
  pending. If every clip fails, the project becomes `failed`.
- `project.ready` webhooks fire once, after the final clip settles.

## Progress model

`ProgressReporter` writes to both `projects.progress/stage` and the active `jobs`
row. Writes are throttled to roughly one commit per second; the SSE endpoint
polls Postgres, not Redis, so progress survives worker restarts.

Approximate bands:

| Stage | Project progress |
| --- | --- |
| Ingest | 1–5 |
| Transcribe | 5–38 |
| Detect | 42–52 |
| Render/thumbnails | 52–98 |
| Ready | 100 |

## Storage layout

```text
projects/<project_id>/source.<ext>          # original upload / yt-dlp output
projects/<project_id>/clips/01.mp4          # rendered clips (rank-based)
projects/<project_id>/thumbnails/01-1.jpg   # rank-variant
```

The database stores keys, never public URLs. The web app signs short-lived GET
URLs with `S3_PUBLIC_ENDPOINT`; the worker uses `S3_ENDPOINT` for uploads.
`S3_PUBLIC_BASE_URL` can bypass signing for a public bucket/CDN.

## Failure semantics

| Failure | Behavior |
| --- | --- |
| Upload missing before start | `409` from `/start` |
| Worker/queue down | `503`, project stays draft/queued |
| Whisper missing | Task fails with an actionable message; `--mock-transcribe` works |
| Ollama down | Heuristic fallback when enabled; otherwise project fails |
| One render fails | Clip `failed`, siblings continue, project can still be ready |
| All renders fail | Project `failed`, error surfaced in UI |
| Webhook fails | Logged; does not fail the clip |

No task silently swallows a project-level failure: `_fail` writes
`projects.error` and a `project.failed` event.

## Concurrency

- Celery concurrency defaults to 2 (`WORKER_CONCURRENCY`).
- Whisper models are cached per process; avoid very high concurrency on one GPU.
- FFmpeg renders are CPU/GPU-heavy; the queue is the throttle.
- Postgres is the source of truth; Redis only holds broker messages.
- Increase worker replicas before raising per-worker concurrency on GPU hosts.

## Security notes

- `WORKER_API_TOKEN` protects every mutating worker route.
- Presigned URLs are time-limited (15 min upload, 1 h read by default).
- The guest user is not authentication. Put real auth in front before exposing
  an instance publicly, and scope every query by `user_id`.
- Webhook secrets must be verified with HMAC-SHA256 and a constant-time compare.
- No shell interpolation of user filenames in FFmpeg commands; arguments are
  passed as a list.

## Extension seams

- **Queue**: FastAPI endpoints are the only enqueue surface. Replace Celery with
  BullMQ/RQ/Dramatiq there.
- **LLM**: `providers/llm.py` implements Ollama/OpenAI plus a heuristic fallback.
- **Diarization**: `providers/__init__.py` exposes a `noop` and a pyannote
  implementation.
- **Thumbnails**: `pipeline/thumbs.py` composes with Pillow or calls ComfyUI.
- **Reframe**: `pipeline/reframe.py` returns a crop plan; swap in tracking.
- **Auth**: add a user resolver in the web data layer and replace
  `DEFAULT_USER_ID`.
