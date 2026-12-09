# Contributing to ClipForge

Thanks for helping. ClipForge is a small, opinionated codebase: Next.js owns the
product surface, Python owns media and models, and Postgres is the contract
between them. Keep changes inside those boundaries.

## Setup

```bash
cp .env.example .env

# Infrastructure only (apps on the host)
docker compose --env-file .env -f infra/docker-compose.yml up -d \
  postgres redis minio minio-init ollama ollama-pull

corepack enable
pnpm install

python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e "apps/worker[dev,scenes]"
```

Run the pieces:

```bash
pnpm dev:web        # Next.js on :3000
pnpm worker:api     # FastAPI on :8001
pnpm worker:celery  # Celery worker
```

The full Compose stack is
`docker compose --env-file .env -f infra/docker-compose.yml up -d`.

## Before opening a PR

```bash
pnpm typecheck
pnpm --filter @clipforge/web test
cd apps/worker && python -m pytest -q
python -m ruff check apps/worker
```

If you touched media behavior, run the offline demo:

```bash
./scripts/make_demo_video.sh
cd apps/worker
python -m clipforge_worker.cli process ../../examples/demo-source.mp4 \
  --out ../../examples/output --mock-transcribe --mock-llm --clips 2
```

Attach the before/after manifest or a screenshot for UI changes.

## Rules of the road

- **No new paid services in the default path.** Optional providers are fine
  behind an interface and an environment flag.
- **No watermarks, telemetry, signup walls or credit meters.**
- **Media never goes through the Next server.** Uploads/downloads use presigned
  URLs; the browser talks to object storage directly.
- **Every long task is a Celery task.** API routes must stay fast.
- **The pipeline must degrade gracefully.** Missing Ollama → heuristic. Missing
  ComfyUI → Pillow. Missing GPU → CPU. Missing diarization → single speaker.
- **Write the event.** New stages should add an `events` row and update
  `projects.stage/progress`; the UI depends on it.
- **Keep scores explainable.** Five axes plus a reasoning string. No opaque
  single number.
- **Preserve the guest path.** New features must work with `DEFAULT_USER_ID`.

## Adding a caption style

1. Add the id to `CaptionStyleId` in `packages/shared/src/types.ts`.
2. Add the preset (name, description, accent, swatch) to
   `packages/shared/src/constants.ts`.
3. Add the ASS style to `apps/worker/clipforge_worker/pipeline/styles.py`.
4. Add/adjust a caption timing test in `apps/worker/tests/`.
5. Check the studio dropdown and the rendered sample.

## Adding an LLM or thumbnail provider

Implement the interface in `apps/worker/clipforge_worker/providers/` or
`pipeline/thumbs.py`, select it with an env var, and keep the existing fallback.
New network calls must be optional and documented in `.env.example`.

## Database changes

- Add a numbered migration in `infra/db/migrations/` (`004_...sql`).
- Never edit an applied migration for existing users; add a new one.
- Update `apps/web/src/lib/serialize.ts` and any worker SQLAlchemy model.
- Migrations must be idempotent where practical.

## Commit style

Conventional prefixes are appreciated but not enforced:

```text
feat(web): add thumbnail A/B picker
fix(worker): clamp caption end times
docs: document S3_PUBLIC_ENDPOINT
```

Keep PRs focused. One feature or fix per PR, with tests and a short rationale.

## Reporting bugs

Include:

- OS, Docker version, GPU/CPU, Python/Node versions
- `docker compose ps` and relevant logs
- `/api/health` and `/capabilities` output (redact tokens)
- the failing project stage and the `project.error` text
- whether `--mock-transcribe` / `--mock-llm` reproduces it

Never paste secrets (`WORKER_API_TOKEN`, S3 keys, HF token, webhook secrets).

## License

By contributing you agree that your changes are licensed under
AGPL-3.0-or-later, the same as the project.
