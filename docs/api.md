# API cookbook

Base URL: `http://clipforge.localhost:4317`. All examples assume the guest user and a
running stack.

## Errors

Web routes return JSON:

```json
{ "error": "Human-readable message", "detail": "optional low-level detail" }
```

Status codes: `400` validation, `404` missing, `409` conflict/not uploaded,
`503` database or worker unavailable.

## Projects

### List recent projects

```bash
curl -s http://clipforge.localhost:4317/api/projects | jq
```

Reads `project_summaries` (ready/total counts and top score).

### Create an upload project

```bash
curl -s http://clipforge.localhost:4317/api/projects \
  -H 'Content-Type: application/json' \
  -d '{
    "sourceType": "upload",
    "filename": "podcast.mp4",
    "contentType": "video/mp4",
    "size": 734003200,
    "title": "Episode 42"
  }' | jq
```

Response:

```json
{
  "project": { "id": "…", "status": "draft", "stage": "created", "…": "…" },
  "upload": {
    "url": "http://localhost:9000/clipforge/projects/…/source.mp4?X-Amz-…",
    "method": "PUT",
    "headers": { "Content-Type": "video/mp4" },
    "key": "projects/…/source.mp4",
    "expiresIn": 900
  }
}
```

Upload the bytes, then start:

```bash
curl -X PUT "$UPLOAD_URL" -H 'Content-Type: video/mp4' --data-binary @podcast.mp4
curl -s -X POST http://clipforge.localhost:4317/api/projects/$PROJECT_ID/start | jq
```

### Create a YouTube project

```bash
curl -s http://clipforge.localhost:4317/api/projects \
  -H 'Content-Type: application/json' \
  -d '{
    "sourceType": "youtube",
    "sourceUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "title": "YouTube import"
  }' | jq
```

The worker asks yt-dlp for HLS streams first; if YouTube still answers `403`,
set `YTDLP_COOKIES_FILE` or `YTDLP_COOKIES_FROM_BROWSER` and restart the
worker (see the README troubleshooting section).

No upload target is returned; `yt-dlp` runs on the worker.

### Snapshot

```bash
curl -s http://clipforge.localhost:4317/api/projects/$PROJECT_ID | jq
```

```json
{
  "project": { "status": "processing", "stage": "rendering", "progress": 64, "…": "…" },
  "clips": [ { "viralityScore": 86, "scores": { "hook": 94, "…": "…" }, "…": "…" } ],
  "jobs": [ { "type": "render", "status": "running", "…": "…" } ],
  "events": [ { "type": "clip.ready", "message": "Clip 1 ready · 86/100", "…": "…" } ]
}
```

### Live updates (SSE)

```bash
curl -N http://clipforge.localhost:4317/api/projects/$PROJECT_ID/events
```

```text
event: snapshot
data: {"project":{…},"clips":[…],"jobs":[…],"events":[…]}

```

Frames are sent every ~1.5 s. The route polls Postgres; it does not subscribe to
Redis. Reconnect automatically after network loss.

### Delete

```bash
curl -X DELETE http://clipforge.localhost:4317/api/projects/$PROJECT_ID
```

Cascades clips, thumbnails and events in Postgres. Object-storage cleanup is a
bucket lifecycle concern.

## Clips

### Change style, preset or cover

```bash
curl -s -X PATCH http://clipforge.localhost:4317/api/clips/$CLIP_ID \
  -H 'Content-Type: application/json' \
  -d '{"captionStyle":"mrbeast","exportPreset":"shorts"}' | jq
```

Changing style or preset sets the clip to `pending` and enqueues a single-clip
render. The response includes `warning` when the DB write succeeded but the
queue call failed.

Set only the cover (no re-render):

```bash
curl -s -X PATCH http://clipforge.localhost:4317/api/clips/$CLIP_ID \
  -H 'Content-Type: application/json' \
  -d '{"selectedThumbnail":1}' | jq
```

### A/B counters

```bash
curl -s -X POST http://clipforge.localhost:4317/api/clips/$CLIP_ID/thumbnail-ab \
  -H 'Content-Type: application/json' \
  -d '{"variant":2,"event":"impression"}' | jq

curl -s -X POST http://clipforge.localhost:4317/api/clips/$CLIP_ID/thumbnail-ab \
  -H 'Content-Type: application/json' \
  -d '{"variant":2,"event":"click"}' | jq
```

A click also sets `selected_thumbnail` and increments impressions.

### Downloads

```bash
# Follows a 307 to a signed URL with Content-Disposition
curl -L -o clip.mp4 http://clipforge.localhost:4317/api/clips/$CLIP_ID/download

curl -L -o cover.jpg \
  "http://clipforge.localhost:4317/api/clips/$CLIP_ID/download?kind=thumb&variant=1"
```

## Worker control plane

Job routes require `Authorization: Bearer $WORKER_API_TOKEN`. `GET /health` and
`GET /capabilities` are public. Mutating routes are limited to
`API_RATE_LIMIT_PER_MINUTE` requests per client IP per minute (default 120;
`/health` and `/capabilities` are exempt).

```bash
TOKEN=change-me-in-production
curl -s http://localhost:8001/capabilities -H "Authorization: Bearer $TOKEN" | jq

curl -s -X POST http://localhost:8001/jobs/process \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"project_id\":\"$PROJECT_ID\"}" | jq

curl -s -X POST http://localhost:8001/jobs/clip/$CLIP_ID/render \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"caption_style":"neon","export_preset":"reels"}' | jq
```

`GET /health` returns DB/Redis/FFmpeg status. Interactive OpenAPI docs:
`http://localhost:8001/docs`.

## Webhook verification

The worker sends:

```http
POST /your-endpoint
Content-Type: application/json
X-ClipForge-Event: project.ready
X-ClipForge-Signature: sha256=<hex hmac-sha256 of the raw body>
```

Node:

```js
import crypto from "node:crypto";

export function verify(rawBody, signature, secret) {
  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
```

Python:

```python
import hashlib, hmac

def verify(raw_body: bytes, signature: str, secret: str) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
```

Example `project.ready` body:

```json
{
  "event": "project.ready",
  "project_id": "…",
  "ready": 6,
  "failed": 1,
  "total": 7,
  "top_score": 92
}
```

Webhooks are best-effort with a 10 s timeout and no retry queue yet.
