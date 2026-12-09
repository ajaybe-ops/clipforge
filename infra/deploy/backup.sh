#!/usr/bin/env bash
# Back up ClipForge metadata (and optionally media).
# Usage: ./infra/deploy/backup.sh /var/backups/clipforge
set -euo pipefail

DEST="${1:-./backups}"
STACK_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$STACK_DIR"

mkdir -p "$DEST"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

echo "→ Postgres dump"
docker compose -f infra/docker-compose.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-clipforge}" -d "${POSTGRES_DB:-clipforge}" -Fc \
  > "$DEST/clipforge-$STAMP.dump"

if command -v mc >/dev/null 2>&1; then
  echo "→ MinIO mirror (optional)"
  mc mirror --overwrite "local/${S3_BUCKET:-clipforge}" "$DEST/minio-$STAMP" || \
    echo "  skipped: configure 'mc alias set local http://localhost:9000 …' first"
else
  echo "→ MinIO mirror skipped (mc not installed)"
fi

echo "✓ backup written to $DEST"
echo "  restore: docker compose exec -T postgres pg_restore -U clipforge -d clipforge < <file>"
