# ClipForge

**Long videos in. Viral shorts out.** An open-source, self-hosted clip factory
that turns podcasts, interviews and YouTube links into 9:16 clips with karaoke
captions and AI thumbnails — for $0 and without uploading your footage to
someone else's cloud.

[![CI](https://github.com/ajaybe-ops/clipforge/actions/workflows/ci.yml/badge.svg)](https://github.com/ajaybe-ops/clipforge/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-FF4D1A.svg)](#license)
![Next.js 14](https://img.shields.io/badge/Next.js-14-black)
![FastAPI](https://img.shields.io/badge/FastAPI-worker-009688)
![FastAPI](https://img.shields.io/badge/Celery-Redis-37814A)

No accounts. No watermarks. No credits. No telemetry. Everything in this repo is
free software, and the default path runs entirely on your machine.

## Screenshots

[![ClipForge landing page](docs/screenshots/landing.jpg)](docs/screenshots/landing.jpg)

| Studio | Project |
| --- | --- |
| [![Studio — upload and capabilities](docs/screenshots/studio.jpg)](docs/screenshots/studio.jpg) | [![Project — scored clips, previews and downloads](docs/screenshots/project.jpg)](docs/screenshots/project.jpg) |

---

## Table of contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Quickstart: Docker](#quickstart-docker)
- [Local mode without Docker](#local-mode-without-docker)
- [Quickstart: CLI only](#quickstart-cli-only)
- [Host development](#host-development)
- [How the pipeline works](#how-the-pipeline-works)
- [Caption styles & export presets](#caption-styles--export-presets)
- [Quality targets](#quality-targets)
- [Configuration](#configuration)
- [HTTP API](#http-api)
- [Webhooks](#webhooks)
- [GPU & performance](#gpu--performance)
- [Deployment](#deployment)
- [Repository layout](#repository-layout)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Design Language](#design-language)
- [Honest deviations from the brief](#honest-deviations-from-the-brief)
- [Roadmap](#roadmap)
- [Contributing, privacy, license](#contributing-privacy-license)

---

## What it does

1. **Ingest** an MP4/MOV/MKV up to 2 GB and 2 hours, or paste a YouTube URL.
2. **Transcribe** locally with faster-whisper `large-v3`, word-level timestamps
   and optional speaker diarization.
3. **Score** overlapping 45-second windows on five axes — hook, emotion,
   quotability, retention, shareability — with Llama 3.1 8B on Ollama, an
   OpenAI-compatible endpoint, or a deterministic heuristic fallback.
4. **Render** 1080×1920 clips with center or face-following reframe, burned ASS
   karaoke captions, loudness normalization and NVENC/libx264.
5. **Thumbnail** every clip three ways with Pillow, or FLUX.1-schnell through
   your own ComfyUI.
6. **Review** live progress over SSE, swap caption styles/presets, pick A/B
   covers, copy captions and download.

A guest user is created automatically. Add real auth later without rewriting the
pipeline — the schema already has `users`, `api_keys` and `webhooks`.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js 14 UI<br/>Studio · Project · SSE"]
  end

  subgraph Control["Control plane"]
    WEB["Next.js server<br/>API routes + signed URLs"]
  end

  subgraph Data
    PG[("Postgres 16<br/>projects · clips · events")]
    REDIS[("Redis 7<br/>Celery broker")]
    MINIO[("MinIO / S3<br/>sources · renders · thumbs")]
  end

  subgraph Worker["Python worker"]
    API["FastAPI :8001<br/>/jobs · /capabilities"]
    CELERY["Celery tasks<br/>transcribe → detect → render"]
    FFMPEG["FFmpeg<br/>crop · ASS · AAC"]
    WHISPER["faster-whisper<br/>large-v3"]
    SCORE["Scoring<br/>Ollama / OpenAI / heuristic"]
    THUMBS["Pillow / ComfyUI<br/>3 variants"]
  end

  subgraph Optional
    OLLAMA["Ollama<br/>llama3.1:8b"]
    COMFY["ComfyUI + FLUX<br/>profile: thumbnails"]
    YTDLP["yt-dlp<br/>YouTube import"]
  end

  UI -->|JSON + SSE| WEB
  WEB -->|SQL| PG
  WEB -->|presign PUT/GET| MINIO
  WEB -->|Bearer token| API
  API -->|enqueue| REDIS
  REDIS --> CELERY
  CELERY --> PG
  CELERY --> MINIO
  CELERY --> FFMPEG
  CELERY --> WHISPER
  CELERY --> SCORE
  SCORE --> OLLAMA
  CELERY --> THUMBS
  THUMBS --> COMFY
  CELERY --> YTDLP
```

**Why two runtimes?** Next.js owns the product surface, auth-ready API routes,
SSE and presigned URLs. Python owns everything that touches models or media.
They meet at a token-protected FastAPI control plane. Heavy work never blocks a
request; every stage runs in Celery.

**Why Celery and not BullMQ?** The worker is Python, and Celery keeps tasks next
to the model code. Redis is still the broker. This is a deliberate deviation
from the original Node-everywhere sketch; see [deviations](#honest-deviations-from-the-brief).

---

## Quickstart: Docker

Requirements: Docker Desktop / Engine with Compose v2, about 12 GB of disk for
images and models, and ideally 16 GB RAM. No GPU required.

```bash
git clone https://github.com/ajaybe-ops/clipforge.git
cd clipforge
cp .env.example .env

docker compose --env-file .env -f infra/docker-compose.yml up -d
```

That starts Postgres, Redis, MinIO, Ollama, the Python worker and the web app.
The first boot also pulls `llama3.1:8b` (≈4.7 GB) and downloads
`faster-whisper large-v3` (≈3 GB) on first transcription. Subsequent runs are
offline.

| Service | URL |
| --- | --- |
| Studio | http://clipforge.localhost:4317 |
| Worker API docs | http://localhost:8001/docs |
| MinIO console | http://localhost:9001 (`clipforge` / `clipforge-secret`) |
| Ollama | http://localhost:11434 |
| Postgres | `localhost:5432` (`clipforge` / `clipforge`) |

`clipforge.localhost` is a loopback name: Chrome, Edge and Firefox resolve
`*.localhost` to `127.0.0.1` with no hosts-file edit. Tools that use the OS
resolver (some CLIs, PowerShell's `Invoke-RestMethod`) cannot; point them at
`http://127.0.0.1:4317` instead. Port `4317` is deliberate, so ClipForge never
collides with the countless apps that grab `3000`.

Wait for the model pull:

```bash
docker compose --env-file .env -f infra/docker-compose.yml logs -f ollama-pull
```

Then open the studio, drop a video, and watch the pipeline.

### GPU

The compose file runs on CPU by default. With NVIDIA drivers and
`nvidia-container-toolkit` installed:

```bash
docker compose --env-file .env \
  -f infra/docker-compose.yml \
  -f infra/docker-compose.gpu.yml \
  up -d
```

The worker auto-detects CUDA for faster-whisper and switches FFmpeg to
`h264_nvenc` when the build supports it. Verify with:

```bash
curl -s http://localhost:8001/capabilities | jq
```

### Optional services

```bash
# ComfyUI + FLUX thumbnails (needs its own models; Pillow is the default)
docker compose --env-file .env -f infra/docker-compose.yml --profile thumbnails up -d

# Single-origin nginx proxy on :8080 (recommended for production)
docker compose --env-file .env -f infra/docker-compose.yml --profile proxy up -d
```

If you use the proxy, set `S3_PUBLIC_ENDPOINT=http://localhost:8080` and
`NEXT_PUBLIC_APP_URL=http://localhost:8080` in `.env`, then rebuild the web
image. See `infra/nginx/nginx.conf`.

### Migrations

`infra/db/migrations/*.sql` run automatically **only when the Postgres volume is
created**. For an existing database:

```bash
for file in infra/db/migrations/*.sql; do
  docker compose --env-file .env -f infra/docker-compose.yml exec -T postgres \
    psql -U clipforge -d clipforge < "$file"
done
```

The app needs `003_views.sql` because the project list reads
`project_summaries`.

---

## Local mode without Docker

`pnpm dev:local` runs the **real pipeline** with no Docker, Redis, MinIO, Ollama
or CUDA. Uploads are transcoded, transcribed, scored, rendered to 9:16 with
karaoke captions, thumbnailed and stored locally.

Requirements: Node 20+, PostgreSQL 14+, Python 3.10–3.12, and a runnable FFmpeg.
The one-command helpers target **Windows** (PowerShell); the worker and the
filesystem storage backend are OS-agnostic if you wire them up yourself. On
Windows the scripts find Postgres under `C:\Program Files\PostgreSQL` (or
`$PG_BIN`), a working FFmpeg (cached to `.dev/tools/ffmpeg.exe`), and Python.

```powershell
pnpm install
pnpm worker:install                 # installs the worker + local extras into Python
pnpm dev:local -- -DownloadModel    # first run: also fetch the ~41 MB Vosk model
```

On Windows you can double-click **`dev.cmd`** instead.

What the command starts:

- a throwaway Postgres cluster in `.dev/pgdata` on `127.0.0.1:55432` (trust auth, localhost only), with every migration applied;
- the FastAPI worker on `127.0.0.1:8001` with **in-process Celery tasks** (`TASK_ALWAYS_EAGER=true`), so no Redis is needed;
- **filesystem storage** in `.dev/storage` (the web app streams it through `/api/storage/...` with HTTP Range support);
- **Vosk** offline transcription with word timestamps (or faster-whisper automatically if it imports);
- **heuristic** five-axis scoring, Pillow thumbnails and `libx264` rendering;
- Next.js on http://clipforge.localhost:4317, with `apps/web/.env.local` generated for you.

| Command | What it does |
| --- | --- |
| `pnpm dev:local` | Database + local worker + web app |
| `pnpm dev:local -- -DownloadModel` | Same, and download the Vosk model if missing |
| `pnpm dev:local -- -NoSeed` | Same, but keep your existing data |
| `pnpm worker:local` | Run just the Docker-free worker |
| `pnpm db:local` | Start/upgrade the database only |
| `pnpm db:local -- -Action stop` | Stop it |
| `pnpm db:local -- -Action reset` | Delete `.dev` and rebuild from scratch |

With the database running, `pnpm dev` (or `pnpm dev:web`) is enough for day-to-day
UI work. Local mode is honest about its limits: face-following reframe, the
large-v3 faster-whisper model, Ollama scoring and ComfyUI thumbnails stay off
unless you install/run them. The Docker stack remains the maximum-quality path.

Demo projects are metadata only, so their covers and previews stay empty until a
real run produces media.

---

## Quickstart: CLI only

You do not need Postgres, Redis or the web app to try the pipeline.

Requirements: Python 3.10–3.12, FFmpeg, and Ollama if you want LLM scoring.

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -e "apps/worker[dev,scenes]"

clipforge doctor
clipforge styles
```

Fastest zero-download demo (synthetic video, mock transcript, heuristic scorer):

```bash
./scripts/make_demo_video.sh          # Windows: scripts\make_demo_video.ps1
clipforge process examples/demo-source.mp4 \
  --out examples/output \
  --mock-transcribe \
  --mock-llm \
  --clips 3
```

Real run:

```bash
clipforge process ~/Videos/podcast.mp4 --out ./clips
clipforge process "https://www.youtube.com/watch?v=..." --out ./clips
```

Outputs: `clips/*.mp4`, `thumbnails/*.jpg`, `captions/*.ass|srt`,
`transcript.json`, `manifest.json`. See [`examples/README.md`](examples/README.md).

---

## Host development

Run infrastructure in Docker, apps on the host (no Docker? see
[Local mode without Docker](#local-mode-without-docker)):

```bash
cp .env.example .env
cp apps/web/.env.local.example apps/web/.env.local
docker compose --env-file .env -f infra/docker-compose.yml up -d \
  postgres redis minio minio-init ollama ollama-pull

corepack enable
pnpm install
pnpm dev:web
```

Next.js only reads env files inside `apps/web`, which is why the web app gets
its own `.env.local`; the worker reads the root `.env`.

In a second terminal, start the worker (Python 3.11 recommended):

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e "apps/worker[dev,scenes]"

# API control plane on :8001
pnpm worker:api

# Celery worker in another terminal
pnpm worker:celery
```

Useful commands:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm seed
pnpm --filter @clipforge/web test

cd apps/worker && python -m pytest -q
```

> Python 3.13/3.14 may fail to build some wheels (ctranslate2, opencv). Use
> Python 3.11 for the worker; the Docker image pins 3.11 for this reason.

---

## How the pipeline works

### 1. Ingest

- Uploads go browser → MinIO with a presigned PUT. The web app never proxies
  gigabytes through Node.
- YouTube imports are downloaded by `yt-dlp` on the worker (best MP4 ≤1080p).
- FFprobe records duration, dimensions, fps, audio presence.

### 2. Transcribe

- faster-whisper `large-v3`, CUDA auto-detect, `float16` on GPU / `int8` on CPU.
- Word timestamps are the source of truth for captions and clip boundaries.
- `--mock-transcribe` or `MOCK_TRANSCRIBE`-style flags exist for demos and tests.
- Diarization is an interface: `noop` by default, `pyannote` optional.

### 3. Detect

- Sliding windows (45 s, 15 s overlap) are scored on five axes.
- The LLM must return strict JSON; malformed output is repaired or rejected.
- Overlapping candidates are merged, deduped and snapped to nearby scene cuts.
- If the LLM is down and `LLM_FALLBACK_HEURISTIC=true`, a deterministic scorer
  takes over. The UI shows all five axis scores and the model's reasoning.

### 4. Render

- 1080×1920 at 30 fps, CRF 20, AAC 192k, `+faststart`.
- `center` crop by default; `face` uses OpenCV Haar detection with smoothing.
- ASS karaoke captions with one active-word highlight per event, 10 ms precision.
- `loudnorm=I=-14:TP=-1.5:LRA=11`, NVENC when available.

### 5. Thumbnails

- Three frames ranked by sharpness and face area.
- Pillow composer adds hook text, score pill and a brand strip.
- ComfyUI provider posts to `/prompt`, waits on `/history`, downloads the result.
- A/B counters live in `thumbnails.impressions` and `thumbnails.clicks`.

### 6. Deliver

- Every stage writes `jobs`, `events` and progress; the web streams snapshots
  over SSE every 1.5 s.
- Webhooks are signed with HMAC-SHA256 and fired on `clip.ready`,
  `project.ready`, `project.failed`.
- Re-rendering a clip with a new style/preset only re-runs that clip.

---

## Caption styles & export presets

Ten caption presets ship in `packages/shared/src/constants.ts` and are mirrored
by the Python ASS writer:

| Style | Look |
| --- | --- |
| `hormozi` | All caps, fat white text, yellow active word, hard stroke |
| `karaoke` | Clean white line, spoken word turns green |
| `mrbeast` | Huge yellow caps, blue shadow |
| `minimal` | Small, centered, subtle |
| `boldbox` | White text in an opaque black box |
| `neon` | Cyan glow, magenta highlight |
| `podcast` | Editorial lower-third with a brand bar |
| `pop` | Pink/purple gradient energy |
| `impact` | Condensed headline, red active word |
| `clean` | Sentence case, calm and thumbnail-friendly |

Export presets: TikTok, Instagram Reels, YouTube Shorts, LinkedIn, X/Twitter.
Each carries a max duration and safe-zone fractions used by the renderer and UI.

Change defaults with `DEFAULT_CAPTION_STYLE`, and set the thumbnail accent with
`BRAND_COLOR` (defaults to the sodium orange `#FF4D1A`, expanded into a
single-hue tint set per variant), or switch caption style per clip in the studio
(queues a single-clip re-render).

---

## Quality targets

These are the targets the implementation is designed around, not a guarantee
for every video:

| Target | Design |
| --- | --- |
| ≤4% WER | faster-whisper large-v3 on clean audio |
| ≥6/10 postable clips | weighted five-axis scoring + human review |
| ≥0.5× realtime CPU, ≥3× GPU | int8 CPU / float16 CUDA + NVENC |
| ≤100 ms caption sync | word timestamps + ASS events at 10 ms |
| No watermarks/paywalls/signup | guest mode, AGPL, local-first |
| Offline after first run | models cached on disk |

The scorer is explainable, not magic. The UI shows all five axes and the
reasoning string so you can disagree with it and re-render.

---

## Configuration

Copy `.env.example` to `.env`. Every setting has a free default.

### Core

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://clipforge:clipforge@localhost:5432/clipforge` | Use `postgres` host inside Compose |
| `REDIS_URL` | `redis://localhost:6379/0` | Celery broker |
| `WORKER_URL` | `http://localhost:8001` | Web → worker |
| `WORKER_API_TOKEN` | `change-me-in-production` | **Change this** |
| `DEFAULT_USER_ID` | `00000000-0000-0000-0000-000000000001` | Guest mode |
| `NEXT_PUBLIC_APP_URL` | `http://clipforge.localhost:4317` | Metadata/links |
| `NEXT_PUBLIC_GITHUB_URL` | upstream repo | Point GitHub buttons at your fork |

### Storage

| Variable | Default | Notes |
| --- | --- | --- |
| `S3_ENDPOINT` | `http://localhost:9000` | Server-side MinIO endpoint |
| `S3_PUBLIC_ENDPOINT` | `http://localhost:9000` | Used **only** to sign browser URLs |
| `S3_PUBLIC_BASE_URL` | empty | Optional CDN/public bucket base |
| `S3_BUCKET` | `clipforge` | Created by `minio-init` |

The split endpoint is intentional: inside Docker the worker talks to
`http://minio:9000`, while the browser needs `http://localhost:9000` (or your
LAN IP). If signed URLs 403 or fail to load, fix `S3_PUBLIC_ENDPOINT` first.

### AI & media

| Variable | Default | Notes |
| --- | --- | --- |
| `WHISPER_MODEL` | `large-v3` | `small`/`base` for slow CPUs |
| `WHISPER_DEVICE` | `auto` | `cuda` / `cpu` |
| `LLM_BACKEND` | `ollama` | `ollama` / `openai` / `heuristic` |
| `OLLAMA_MODEL` | `llama3.1:8b` | Pull before first run |
| `LLM_FALLBACK_HEURISTIC` | `true` | Keep working when Ollama is down |
| `CLIP_MIN_SECONDS` / `CLIP_MAX_SECONDS` | `15` / `60` | Candidate bounds |
| `MAX_CLIPS_PER_HOUR` | `12` | Density cap |
| `REFRAME_MODE` | `center` | `center` / `face` |
| `THUMBNAIL_PROVIDER` | `pillow` | `pillow` / `comfyui` |
| `VIDEO_ENCODER` | `auto` | `h264_nvenc` / `libx264` |
| `RENDER_CRF` | `20` | Quality/size trade-off |

See `.env.example` for the complete list, including diarization, YouTube
cookies, webhook timeout and rate limits.

---

## HTTP API

All browser routes are same-origin Next.js routes. Worker job routes require
`Authorization: Bearer $WORKER_API_TOKEN`; `/health` and `/capabilities` are
public. The worker is not meant to be exposed directly to browsers.

### Web app

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Database + worker status |
| `GET` | `/api/capabilities` | Passthrough of worker capabilities |
| `GET` | `/api/projects` | Recent projects from `project_summaries` |
| `POST` | `/api/projects` | Create an upload project or YouTube import |
| `GET` | `/api/projects/:id` | Full snapshot: project, clips, jobs, events |
| `DELETE` | `/api/projects/:id` | Delete project (cascades clips/media rows) |
| `POST` | `/api/projects/:id/start` | Queue transcription |
| `GET` | `/api/projects/:id/events` | SSE stream (`event: snapshot`) |
| `PATCH` | `/api/clips/:id` | Change caption style / preset / cover |
| `POST` | `/api/clips/:id/thumbnail-ab` | Record impression or click |
| `GET` | `/api/clips/:id/download` | Redirect to signed MP4 |
| `GET` | `/api/clips/:id/download?kind=thumb&variant=0` | Signed cover JPEG |

Create an upload:

```bash
curl -s http://clipforge.localhost:4317/api/projects \
  -H 'Content-Type: application/json' \
  -d '{"sourceType":"upload","filename":"talk.mp4","contentType":"video/mp4","size":104857600}'
```

The response contains `project` and a presigned `upload` target. PUT the bytes
to `upload.url` with the returned headers, then `POST /api/projects/:id/start`.

YouTube import:

```bash
curl -s http://clipforge.localhost:4317/api/projects \
  -H 'Content-Type: application/json' \
  -d '{"sourceType":"youtube","sourceUrl":"https://youtu.be/dQw4w9WgXcQ","title":"Demo"}'
```

### Worker

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | DB, Redis, FFmpeg |
| `GET` | `/capabilities` | CUDA, models, encoder, ComfyUI |
| `POST` | `/jobs/process` | Enqueue full pipeline |
| `POST` | `/jobs/clip/:id/render` | Re-render one clip |
| `POST` | `/jobs/project/:id/retry` | Reset and retry |
| `GET` | `/jobs/:task_id` | Celery task state |
| `GET` | `/projects/:id/events` | Debug event list |

Interactive docs: http://localhost:8001/docs.

---

## Webhooks

Webhook rows live in Postgres (`url`, `secret`, `events[]`, `active`). The worker
delivers JSON with:

```http
X-ClipForge-Event: project.ready
X-ClipForge-Signature: sha256=<hex hmac of the raw body>
```

Verify the HMAC before trusting the payload. Events: `clip.ready`,
`project.ready`, `project.failed`. Delivery is best-effort with a 10 s timeout;
there is no retry queue yet (see roadmap). Manage rows directly in SQL for now.

---

## GPU & performance

- **NVIDIA**: install drivers + `nvidia-container-toolkit`, use
  `infra/docker-compose.gpu.yml`. The worker requests `gpu` capability.
- **Apple Silicon**: run the worker natively with `WHISPER_DEVICE=cpu` and
  `VIDEO_ENCODER=h264_videotoolbox`; Docker does not pass through Metal.
- **CPU-only**: set `WHISPER_MODEL=small` or `base`, `WHISPER_COMPUTE_TYPE=int8`,
  `RENDER_PRESET=veryfast`. Expect roughly 0.5–1× realtime on a modern laptop.
- **RAM**: large-v3 wants ~4–6 GB; the web app and Postgres are light. 16 GB is
  comfortable. Ollama 8B needs ~6 GB more.

Measure with `render_ms` on each clip and the `jobs` table.

---

## Deployment

The recommended production shape is a single Linux box (Hetzner CX/CPX, a
homelab server, or any VPS with enough disk):

```bash
git clone … /opt/clipforge && cd /opt/clipforge
cp .env.example .env
# set WORKER_API_TOKEN, S3_PUBLIC_ENDPOINT, NEXT_PUBLIC_APP_URL
docker compose --env-file .env -f infra/docker-compose.yml up -d
```

Put Caddy/Traefik/nginx in front for TLS. If you use the bundled nginx profile,
set the browser-facing URLs to the proxy origin and rebuild.

Templates and notes live in [`infra/deploy/`](infra/deploy/README.md). Object
storage can be swapped for Cloudflare R2 or any S3-compatible service by
changing the `S3_*` variables; the browser still needs a reachable public
endpoint. Managed Postgres works if you apply the migrations.

Fly.io and Railway can host the web app, but the worker needs FFmpeg, model
caches, persistent storage and optionally a GPU. Treat them as a split
deployment, not a one-click button. GPU workers belong on a provider that
supports CUDA containers.

---

## Repository layout

```text
clipforge/
├── apps/
│   ├── web/                 # Next.js 14 App Router, Tailwind, SSE, API routes
│   │   ├── src/app/         # landing, studio, project, api routes
│   │   ├── src/components/  # landing, studio, project UI
│   │   └── src/lib/         # db, storage, worker client, serializers
│   └── worker/              # FastAPI + Celery + media/AI pipeline
│       ├── clipforge_worker/
│       │   ├── api.py       # control plane
│       │   ├── tasks.py     # Celery orchestration
│       │   ├── pipeline/    # ingest, transcribe, detect, render, thumbs
│       │   └── providers/   # LLM, diarization, heuristic scorer
│       └── tests/           # 37 pytest tests
├── packages/
│   ├── shared/              # types, captions, presets, scoring constants
│   └── ui/                  # shadcn-style primitives
├── infra/
│   ├── docker-compose.yml   # full stack + optional profiles
│   ├── db/migrations/       # schema, guest seed, project_summaries view
│   ├── nginx/               # single-origin proxy
│   ├── comfyui/             # FLUX img2img workflow
│   └── deploy/              # deployment notes and samples
├── scripts/                 # demo media, DB seed
├── examples/                # offline sample workflow
└── docs/                    # architecture, API, troubleshooting
```

---

## Testing

```bash
# Python worker (no GPU or network required for most tests)
cd apps/worker
python -m pytest -q

# Frontend unit tests (web + shared)
pnpm --filter @clipforge/web test
pnpm --filter @clipforge/shared test

# Lint + types
pnpm --filter @clipforge/web lint
pnpm typecheck
```

The Python suite (42 tests) covers caption timing, candidate scoring/merging,
heuristic calibration, LLM JSON repair, YouTube format selection, the
ffprobe→PyAV fallback, thumbnail composition and FFmpeg argument building.
Frontend tests (26) cover score weighting and formatting helpers, YouTube URL
parsing, plus stage/status mapping and clip presentation.

End-to-end media tests need FFmpeg and a synthetic source; see
`examples/README.md`. There is no browser E2E suite yet.

---

## Troubleshooting

**Studio says Postgres is not reachable.**
Start `postgres` and apply `infra/db/migrations/*.sql`. The project list needs
the `project_summaries` view from `003_views.sql`.

**Upload finishes, then "worker unreachable".**
The Next server cannot reach `WORKER_URL`. Inside Compose it is
`http://worker:8001`; on the host it is `http://localhost:8001`. Check the token
matches `WORKER_API_TOKEN`.

**Signed video URLs 403 / images do not load.**
`S3_PUBLIC_ENDPOINT` must be reachable from the browser, not from the container.
Phone testing? Use your LAN IP, not `localhost`. MinIO CORS lives in
`infra/minio/cors.json`.

**YouTube import fails with `HTTP 403` or "sign in to confirm you're not a bot".**
ClipForge asks yt-dlp for HLS (`m3u8`) streams first, because YouTube's direct
HTTPS URLs often need a PO token. If a video is still refused, update yt-dlp
(`pip install -U yt-dlp`) and give it a signed-in session: export a Netscape
cookie file and set `YTDLP_COOKIES_FILE=/path/to/cookies.txt`, or set
`YTDLP_COOKIES_FROM_BROWSER=chrome` (also `edge`, `firefox`, `brave`) and
restart the worker. Only download content you have the rights to use.

**`ffprobe` is blocked by Windows Application Control (`WinError 4551`).**
ClipForge automatically falls back to PyAV, which reads the file without
spawning `ffprobe.exe`. Ingestion continues; the warning in the worker log is
expected on locked-down machines.

**"No clip candidates passed the quality threshold."**
The video may be too short, too quiet or monotone. Lower
`MIN_CLIPS`/`CLIP_MIN_SECONDS`, try `LLM_BACKEND=heuristic`, or check the
transcript in `project.transcript`. Silence produces no words and no candidates.

**Ollama is slow or missing.**
`docker compose --env-file .env -f infra/docker-compose.yml logs ollama-pull` then
`docker compose --env-file .env -f infra/docker-compose.yml exec ollama ollama list`.
Set `LLM_FALLBACK_HEURISTIC=true` to keep working without it.

**CUDA not detected.**
`curl :8001/capabilities | jq .cuda`. Confirm the GPU override file is used and
that `nvidia-smi` works inside the container. CPU fallback is intentional.

**FFmpeg `ass` filter not found.**
Your FFmpeg build lacks libass. Use the bundled worker image or install a full
FFmpeg build.

**Re-render does nothing.**
Check `/api/health` and the worker logs. The PATCH route returns a `warning`
when the DB write succeeded but the queue call failed.

**`next build` fails on Windows with `EPERM: operation not permitted, symlink`.**
Next's standalone tracer needs symlink privileges. Build inside Docker, enable
Windows Developer Mode, move the repo out of OneDrive, or run
`NEXT_DISABLE_STANDALONE=1 pnpm --filter @clipforge/web build` for a local
verification build (Docker builds still use standalone output).

**`next dev` fails after a build, or `.next` cannot be deleted.**
A previous build can leave `.next/standalone` with files OneDrive locks.
`pnpm dev:local` clears `.next` first with a junction-safe delete; if you hit this
manually, pause OneDrive sync and remove `apps/web/.next`.

---

## Design Language

ClipForge looks like an editing bay at 2am, not a SaaS dashboard. Four rules
keep it there.

**Content is the star.** The video frame is always the brightest surface.
Chrome recedes into near-black (`#0A0A0B`), panels (`#111113`) and hairlines.
Cards never cast shadows; depth comes from a 1px border (`#232326`) and a
slightly lighter surface, never from blur. A 3% SVG grain covers the app so the
dark palette reads analog instead of flat.

**One accent.** Sodium orange `#FF4D1A` is the darkroom safety light: at most
once per viewport, usually the primary action or the REC dot. Everything else is
grayscale. Semantic colour (green, amber, grey) belongs to virality scores and
status only. Purple gradients, glassmorphism and emoji icons are banned.

**Editorial tension.** Instrument Serif appears only in headlines, clip titles
and large numeric readouts — the Criterion note inside a technical room. Geist
Sans carries UI copy; Geist Mono carries timestamps, scores, dimensions and
shortcuts. Numbers should read like instrument values, not marketing stats.

**Tactile motion.** Nothing appears instantly. Controls press to 0.98 with a
spring return. Progress is a strip of small frames filling left to right, never
a spinner. Clip cards enter with a 60ms stagger; scores spring from zero so they
feel measured. Use 120ms for hover, 300ms for layout, 420ms for sheets, and keep
ambient loops between four and eight seconds. `prefers-reduced-motion` collapses
springs to near-instant transitions and stops the reel and previews.

Tokens live in `apps/web/src/lib/design-tokens.ts` and are mapped in
`tailwind.config.ts`; never hard-code a hex. Radii are 8px for controls, 12px
for cards, 16px for modals, 6px for frames. A complete light theme ships under
`[data-theme="light"]` with the orange preserved - not a dimmed copy of dark.

Instrument Serif is self-hosted in `apps/web/src/app/fonts/` (SIL OFL 1.1,
license included). Geist ships from the `geist` package. No font is fetched
from Google at build or runtime, so the production build works offline.

---

## Honest deviations from the brief

- **Celery instead of BullMQ.** The media/AI worker is Python; Celery avoids a
  second job system and keeps model code with task code. Redis remains the
  broker. If you want a Node-only queue, the FastAPI layer is the seam to
  replace.
- **Guest mode, not full auth.** There is one default user and no signup. The
  schema is auth-ready, but adding Auth.js/Clerk and scoping queries by
  `user_id` is intentionally left to you.
- **Thumbnails are 1080×1920**, not 1500×2000. It matches the delivered video
  frame and avoids surprising crops on every platform.
- **Face reframe is opt-in** (`REFRAME_MODE=face`) and uses OpenCV Haar
  cascades by default. MediaPipe is listed as an optional extra; center crop is
  the reliable default.
- **ComfyUI/FLUX is optional and not bundled with model weights.** The workflow
  expects `flux1-schnell.safetensors`, `t5xxl_fp8_e4m3fn.safetensors`,
  `clip_l.safetensors` and `ae.safetensors` in your ComfyUI models folder.
  Pillow always works.
- **pyannote diarization is an interface, not a default.** It needs a Hugging
  Face token and accepted model terms.
- **No browser E2E suite yet.** Unit/API/pipeline tests exist; Playwright is on
  the roadmap.
- **Webhooks have no retry queue.** They are signed and best-effort.
- **Batch mode is API-first today.** Each `POST /api/projects` + `/start` pair is
  independent, so scripts can queue many sources; the dedicated multi-file queue
  screen with per-project concurrency controls is on the roadmap.
- **The results grid shows only actions with endpoints.** Download, copy caption
  and choose-thumbnail are real; per-clip delete and "regenerate thumbnail" are
  omitted rather than rendered as dead buttons.
- **Thumbnail selection is the A/B choice among three pipeline variants.** The
  inline headline editor from the brief is not exposed, because overlay text is
  burned in server-side and there is no endpoint to re-render it yet.
- **Export platform chips move the safe-zone guide.** Every preset renders at
  1080×1920, so changing the chip does not re-encode the already-finished file.
- **The landing mock is an animated rendering of the bay**, not a recorded video
  or a fake browser screenshot. It uses the same components as the real screen.

None of these change the promise: the default path is free, local, watermark-free
and inspectable.

---

## Roadmap

- Auth.js + per-user scoping and API keys UI
- Playwright E2E against the Compose stack
- Webhook retry/backoff and a webhook management screen
- MediaPipe face tracking + speaker-aware reframe
- Timeline editor for manual trim boundaries
- S3 multipart uploads for >2 GB sources
- Optional translation / subtitle tracks
- Batch queue screen with per-project concurrency controls

---

## Contributing, privacy, license

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening a PR.
- [`PRIVACY.md`](PRIVACY.md) describes exactly what leaves your machine
  (default: nothing).
- Code is **AGPL-3.0-or-later**. Model and footage licenses are your
  responsibility; see the FAQ and `PRIVACY.md`.

Built for creators who would rather own the stack.
