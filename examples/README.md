# Examples

These examples are intentionally synthetic and offline-friendly: they exercise
the whole pipeline without a GPU, a model download, Postgres, Redis or the web
app.

## 1. Generate a source video (FFmpeg only)

```bash
# Linux / macOS / Git Bash
./scripts/make_demo_video.sh

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts/make_demo_video.ps1
```

Both create `examples/demo-source.mp4` — four minutes of 1280×720 test pattern
with a 440 Hz tone. It is boring on purpose: the mock transcript gives the
scorer something to work with.

## 2. Run the CLI with mock AI

```bash
# from the repo root, after `pip install -e "apps/worker[dev]"`
clipforge process examples/demo-source.mp4 \
  --out examples/output \
  --mock-transcribe \
  --mock-llm \
  --clips 3
```

No Whisper download, no Ollama call. FFmpeg still does a real render, so this
is the fastest way to verify crop, captions, audio and thumbnails.

Expected tree:

```text
examples/output/
├── captions/
│   ├── 01-stop-posting-clips-without-a-hook.ass
│   ├── 01-stop-posting-clips-without-a-hook.srt
│   └── ...
├── clips/
│   ├── 01-stop-posting-clips-without-a-hook.mp4
│   ├── 02-your-viewer-is-one-swipe-away.mp4
│   └── 03-make-a-promise-you-actually-keep.mp4
├── thumbnails/
│   ├── 01-stop-posting-clips-without-a-hook-1.jpg
│   ├── 01-stop-posting-clips-without-a-hook-2.jpg
│   └── ...
├── manifest.json
└── transcript.json
```

`manifest.json` is the machine-readable contract: source metadata, transcript
stats, per-clip scores, output paths and render time.

## 3. Seed the web dashboard

With Postgres running and migrated:

```bash
python scripts/seed_demo.py
```

This inserts a finished project and an in-progress project with scores and
events. It does **not** create media, so previews stay empty until you run a
real project or upload the synthetic video through the studio.

## Using a real video

```bash
clipforge process ~/Videos/podcast.mp4 --out ./clips
# GPU Whisper + Ollama scoring + 1080×1920 renders
```

The first run downloads `large-v3` into the Hugging Face cache (about 3 GB) and
the worker pulls `llama3.1:8b` into Ollama (about 4.7 GB). After that the
pipeline is fully offline.
