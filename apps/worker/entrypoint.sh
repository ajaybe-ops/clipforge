#!/usr/bin/env bash
set -euo pipefail

DATA_DIR="${DATA_DIR:-/data}"
mkdir -p "$DATA_DIR"
mkdir -p /root/.cache/huggingface

echo "ClipForge worker starting"
echo "  data:      $DATA_DIR"
echo "  concurrency: ${WORKER_CONCURRENCY:-2}"
echo "  encoder:   ${VIDEO_ENCODER:-auto}"

celery -A clipforge_worker.tasks:celery_app worker \
  --loglevel=INFO \
  --concurrency="${WORKER_CONCURRENCY:-2}" \
  --max-tasks-per-child=12 &
CELERY_PID=$!

uvicorn clipforge_worker.api:app \
  --host 0.0.0.0 \
  --port 8001 \
  --workers 1 \
  --proxy-headers &
API_PID=$!

shutdown() {
  kill -TERM "$CELERY_PID" "$API_PID" 2>/dev/null || true
  wait "$CELERY_PID" "$API_PID" 2>/dev/null || true
}
trap shutdown SIGTERM SIGINT

# Exit if either process dies so Docker can restart the container.
wait -n "$CELERY_PID" "$API_PID"
