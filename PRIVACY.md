# Privacy

ClipForge is designed so that the default installation never sends your footage,
transcript, scores or usage data anywhere.

## Default self-hosted path

| Data | Where it goes |
| --- | --- |
| Source video | Browser → your MinIO bucket |
| Audio extracted for Whisper | Worker temp directory, deleted after transcription |
| Transcript | Your Postgres |
| LLM prompts (transcript windows) | Your local Ollama instance |
| Rendered clips / thumbnails | Your MinIO bucket |
| Progress events | Your Postgres |
| Telemetry / analytics / crash reports | **None** |

There is no account, no email, no cookie banner, no third-party script and no
phone-home call in the default code. The web app stores no client-side analytics.

## Optional network calls you can configure

These are off or local by default:

- **YouTube import** — `yt-dlp` connects to YouTube only when you paste a URL.
- **Remote LLM** — if `LLM_BACKEND=openai`, transcript windows go to the
  OpenAI-compatible endpoint you configure (`OPENAI_BASE_URL`).
- **Hosted storage** — if you point `S3_*` at Cloudflare R2 or another provider,
  media lives there instead of MinIO.
- **Diarization** — `pyannote` may download models from Hugging Face and needs
  an `HF_TOKEN`.
- **ComfyUI** — local HTTP only; FLUX model downloads are managed by ComfyUI.
- **Webhooks** — only to URLs you insert into the `webhooks` table.
- **Model downloads** — faster-whisper, Ollama and ComfyUI fetch model weights
  once, then cache them.
- **Fonts/images in the UI** — no external font CDN; system/Inter fallbacks.

If you deploy a public instance, *you* become the operator. Add authentication,
TLS, rate limits, retention rules and a privacy notice appropriate for your
jurisdiction. The bundled guest mode is not a security boundary.

## Data retention

- Deleting a project cascades clips, thumbnails and events in Postgres.
- Objects in MinIO are not automatically deleted by the SQL cascade. Clean the
  bucket or add a lifecycle rule if you need hard deletion.
- Worker temp files live under `DATA_DIR/projects/<id>`; remove the directory
  when you delete a project.
- Model caches live in Docker volumes (`whisper_cache`, `ollama_data`,
  `comfyui_data`) and are safe to delete when you no longer need offline runs.

## Model and content licenses

ClipForge code is AGPL-3.0-or-later, but models and footage have their own terms:

- faster-whisper / Whisper: MIT (check the specific model card)
- Llama 3.1: Meta Llama 3.1 Community License
- FLUX.1-schnell: Apache-2.0 (verify the exact checkpoint)
- pyannote: MIT code, gated model terms on Hugging Face
- FFmpeg: LGPL/GPL depending on build flags
- Your footage: yours. Only process content you have the rights to use, and
  follow each platform's terms when publishing.

## Contact

Open a GitHub issue for privacy questions about the code. Do not include
personal data or secrets in issues.
