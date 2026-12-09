# Deployment notes

The happy path is one Linux host running the Compose stack. Everything is
stateful and local-first, so a VPS with a disk is a better fit than an
ephemeral PaaS.

## Recommended: single host (Hetzner / homelab)

1. Provision Ubuntu 24.04 with 4+ vCPU, 16 GB RAM and 80+ GB disk (more if you
   keep many sources). A GPU host is optional but makes transcription much
   faster.
2. Install Docker Engine + Compose plugin, then:

```bash
sudo mkdir -p /opt/clipforge && sudo chown $USER /opt/clipforge
git clone https://github.com/ajaybe-ops/clipforge.git /opt/clipforge
cd /opt/clipforge
cp .env.example .env
```

3. Set at least:

```dotenv
APP_ENV=production
WORKER_API_TOKEN=<openssl rand -hex 32>
POSTGRES_PASSWORD=<openssl rand -hex 24>
S3_SECRET_KEY=<openssl rand -hex 24>
NEXT_PUBLIC_APP_URL=https://clips.example.com
S3_PUBLIC_ENDPOINT=https://clips.example.com
```

4. Start:

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d
docker compose --env-file .env -f infra/docker-compose.yml logs -f ollama-pull
```

5. TLS in front. The bundled `proxy` profile listens on `:8080` and routes both
   Next and MinIO. Put Caddy on `:80/:443` in front of it:

```caddyfile
clips.example.com {
    reverse_proxy 127.0.0.1:8080
    request_body {
        max_size 2GB
    }
}
```

If you prefer not to use the bundled nginx, set the browser-facing endpoint to a
separate MinIO hostname and update `infra/minio/cors.json`.

### systemd (optional)

`infra/deploy/clipforge.service` keeps Compose running across reboots:

```bash
sudo cp infra/deploy/clipforge.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now clipforge
```

### GPU host

Install NVIDIA drivers and `nvidia-container-toolkit`, then use the override:

```bash
docker compose --env-file .env -f infra/docker-compose.yml -f infra/docker-compose.gpu.yml up -d
```

### Backups

Postgres is the only irreplaceable metadata; media can be regenerated from the
source. MinIO holds sources and outputs, so back up the bucket too if sources
are not stored elsewhere.

```bash
# nightly cron
./infra/deploy/backup.sh /var/backups/clipforge
```

The script dumps Postgres with `pg_dump`, and optionally mirrors MinIO with
`mc`. Test restores.

### Updating

```bash
cd /opt/clipforge
git pull
docker compose --env-file .env -f infra/docker-compose.yml build
docker compose --env-file .env -f infra/docker-compose.yml up -d
```

Apply new SQL migrations manually on an existing volume (see README).

## Object storage: Cloudflare R2 or S3

Change:

```dotenv
S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com
S3_PUBLIC_ENDPOINT=https://<account>.r2.cloudflarestorage.com
S3_ACCESS_KEY=â€¦
S3_SECRET_KEY=â€¦
S3_BUCKET=clipforge-media
S3_REGION=auto
S3_FORCE_PATH_STYLE=false
```

CORS must allow your app origin with `GET, PUT, HEAD` and `ETag` exposure. If
the bucket is public, set `S3_PUBLIC_BASE_URL` to skip signing.

## Fly.io

You can run the Next.js image:

```bash
fly launch --no-deploy
fly secrets set DATABASE_URL=â€¦ S3_ENDPOINT=â€¦ S3_PUBLIC_ENDPOINT=â€¦ \
  WORKER_URL=â€¦ WORKER_API_TOKEN=â€¦
fly deploy
```

Caveats:

- The worker needs FFmpeg, model caches and persistent disk. Run it on a
  separate machine (or a GPU provider) and point `WORKER_URL` at it.
- Postgres/Redis/MinIO should be managed services or separate apps.
- Model caches are large; use a volume and expect a cold first run.
- There is no one-click Fly/Railway template because a media worker is not a
  stateless web process.

A minimal `fly.toml` is in this folder; adapt the app name and region.

## Railway

- Create the web service from the repo root with
  `dockerfilePath = "apps/web/Dockerfile"`.
- Add managed Postgres and Redis.
- Add a bucket (R2) rather than running MinIO.
- Deploy the worker as a separate service using `apps/worker/Dockerfile` with a
  volume for `/data` and `/root/.cache/huggingface`.
- Set `WORKER_URL` on the web service to the worker's private URL.

`railway.json` in this folder is a starting point, not a verified template.

## Security checklist

- [ ] `WORKER_API_TOKEN` changed from the default
- [ ] Postgres and MinIO ports not exposed publicly
- [ ] TLS terminated in front of the app
- [ ] Real auth added if the instance is public (guest mode is not auth)
- [ ] `S3_PUBLIC_ENDPOINT` matches what browsers can reach
- [ ] Webhook secrets stored outside source control
- [ ] Backups tested, including a restore
- [ ] Disk monitoring (model caches and sources grow)
- [ ] Rate limits / reverse-proxy body limits set

