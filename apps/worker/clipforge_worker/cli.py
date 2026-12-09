"""Command line interface.

    clipforge doctor
    clipforge process input.mp4 --out ./output
    clipforge process "https://youtube.com/watch?v=..." --mock-llm

The `process` command is the MVP: upload → transcribe → detect → render with
captions → thumbnails → manifest, with no database or web server required.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from .config import settings
from .ffmpeg_utils import ffmpeg_available
from .logging import configure_logging, get_logger
from .pipeline.pipeline import PipelineOptions, run_pipeline

log = get_logger(__name__)

BANNER = r"""
   ___ _ _       ___                   
  / __| (_)_ __ | __|__ _ _ __ _ ___
 | (__| | | '_ \| _/ _ \ '_/ _` / -_)
  \___|_|_| .__/|_|\___/_| \__, \___|
          |_|              |___/
  long video in → viral shorts out. free forever.
"""


def main(argv: list[str] | None = None) -> int:
    configure_logging()
    parser = argparse.ArgumentParser(prog="clipforge", description="ClipForge CLI")
    parser.add_argument("--version", action="version", version="ClipForge 0.1.0")
    subparsers = parser.add_subparsers(dest="command", required=True)

    process = subparsers.add_parser("process", help="Run the full pipeline end-to-end")
    process.add_argument("source", help="Video path, direct URL, or YouTube URL")
    process.add_argument("--out", default="./output", help="Output directory")
    process.add_argument("--title", default=None, help="Project title")
    process.add_argument("--clips", type=int, default=None, help="Maximum clips to render")
    process.add_argument("--style", default=settings.default_caption_style, help="Caption style id")
    process.add_argument("--preset", default="tiktok", help="Export preset id")
    process.add_argument(
        "--mock-transcribe",
        action="store_true",
        help="Use a scripted transcript (no Whisper download) for demos/tests",
    )
    process.add_argument(
        "--mock-llm",
        action="store_true",
        help="Use the deterministic heuristic scorer instead of Ollama",
    )
    process.add_argument("--keep-temp", action="store_true", help="Keep intermediate audio/renders")
    process.add_argument("--json", action="store_true", help="Print the manifest as JSON")

    subparsers.add_parser("doctor", help="Check FFmpeg, GPU, Whisper, Ollama, ComfyUI, DB")
    subparsers.add_parser("styles", help="List caption styles and export presets")

    args = parser.parse_args(argv)

    if args.command == "process":
        return command_process(args)
    if args.command == "doctor":
        return command_doctor()
    if args.command == "styles":
        return command_styles()
    return 1


def command_process(args) -> int:
    if not ffmpeg_available():
        print("✗ FFmpeg is required. Install it or run `docker compose up`.", file=sys.stderr)
        return 2
    started = time.time()
    outdir = Path(args.out).resolve()
    workdir = settings.data_dir / "cli" / f"run-{int(started)}"
    options = PipelineOptions(
        outdir=outdir,
        workdir=workdir,
        style=args.style,
        preset=args.preset,
        clip_limit=args.clips,
        mock_transcribe=args.mock_transcribe,
        mock_llm=args.mock_llm,
        keep_temp=args.keep_temp,
        title=args.title,
    )
    print(BANNER)
    print(f"Source   {args.source}")
    print(f"Output   {outdir}")
    print(f"Style    {args.style}   Preset  {args.preset}")
    print(f"Mode     {'mock transcript' if args.mock_transcribe else 'faster-whisper'} · "
          f"{'heuristic' if args.mock_llm or settings.llm_backend == 'heuristic' else settings.llm_backend}")
    print("─" * 72)
    last_stage = ""

    def on_event(stage: str, fraction: float, message: str) -> None:
        nonlocal last_stage
        if stage != last_stage:
            if last_stage:
                print()
            last_stage = stage
        bar_width = 24
        filled = int(bar_width * fraction)
        bar = "█" * filled + "░" * (bar_width - filled)
        print(f"\r{stage:<11} [{bar}] {fraction * 100:5.1f}%  {message[:58]:<58}", end="", flush=True)

    try:
        result = run_pipeline(args.source, options, on_event=on_event)
    except KeyboardInterrupt:
        print("\nCancelled.")
        return 130
    except Exception as exc:
        print(f"\n✗ Pipeline failed: {exc}", file=sys.stderr)
        log.debug("pipeline exception", exc_info=True)
        return 1
    elapsed = time.time() - started
    print()
    print("─" * 72)
    print(f"✓ {len(result.clips)} clips in {elapsed:.1f}s → {outdir}")
    print()
    print(f"{'#':<3} {'SCORE':<6} {'TIME':<12} {'TITLE'}")
    print("─" * 72)
    for clip in result.clips:
        start = _mmss(clip["start"])
        end = _mmss(clip["end"])
        print(f"{clip['rank']:<3} {clip['overall']:<6.0f} {start}–{end:<6} {clip['title'][:42]}")
    print()
    print(f"Manifest: {result.manifest_path}")
    print(f"Videos:   {outdir / 'clips'}")
    print(f"Thumbs:   {outdir / 'thumbnails'}")
    if args.json:
        print(json.dumps(result.manifest(), indent=2, default=str))
    return 0


def command_doctor() -> int:
    print(BANNER)
    checks: list[tuple[str, bool, str]] = []

    checks.append(("FFmpeg", ffmpeg_available(), settings.ffmpeg_bin))
    if ffmpeg_available():
        checks.append(("NVENC encoder", "nvenc" in _ffmpeg_encoders(), settings.resolved_encoder()))

    try:
        import faster_whisper  # noqa: F401

        checks.append(("faster-whisper", True, settings.whisper_model))
    except Exception:
        checks.append(("faster-whisper", False, "pip install faster-whisper"))

    from .config import _cuda_available

    checks.append(("CUDA", _cuda_available(), settings.whisper_runtime()[0]))

    try:
        import httpx

        response = httpx.get(f"{settings.ollama_url}/api/tags", timeout=3)
        models = [m.get("name") for m in response.json().get("models", [])]
        checks.append(("Ollama", response.status_code == 200, ", ".join(models[:4]) or "no models pulled"))
    except Exception as exc:
        checks.append(("Ollama", False, f"{exc} — run `ollama pull {settings.ollama_model}`"))

    try:
        import httpx

        response = httpx.get(f"{settings.comfyui_url}/system_stats", timeout=2)
        checks.append(("ComfyUI", response.status_code == 200, settings.thumbnail_provider))
    except Exception:
        checks.append(("ComfyUI", False, "optional · Pillow thumbnails will be used"))

    try:
        from sqlalchemy import text

        from .db import engine

        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        checks.append(("Postgres", True, settings.database_url.split("@")[-1]))
    except Exception:
        checks.append(("Postgres", False, "docker compose up -d postgres"))

    try:
        import redis

        redis.Redis.from_url(settings.redis_url, socket_timeout=2).ping()
        checks.append(("Redis", True, settings.redis_url))
    except Exception:
        checks.append(("Redis", False, "docker compose up -d redis"))

    for name, ok, detail in checks:
        mark = "✓" if ok else "✗"
        print(f" {mark} {name:<16} {detail}")

    print()
    from .providers.heuristic import calibration_examples, score_text

    hook_scores, _ = score_text(
        calibration_examples()[0]["text"], calibration_examples()[0]["duration"]
    )
    boring_scores, _ = score_text(
        calibration_examples()[1]["text"], calibration_examples()[1]["duration"]
    )
    calibrated = hook_scores.overall() > boring_scores.overall() + 10
    print(
        f" {'✓' if calibrated else '✗'} Heuristic calibration   "
        f"hook-heavy {hook_scores.overall():.0f} vs boring {boring_scores.overall():.0f}"
    )
    print()
    print("Next: clipforge process <video> --mock-transcribe --mock-llm")
    return 0


def command_styles() -> int:
    from .pipeline.styles import CAPTION_STYLES

    print("Caption styles:")
    for style in CAPTION_STYLES.values():
        print(f"  {style.id:<10} {style.name:<12} {style.font} {style.font_size}pt")
    print("\nExport presets: tiktok, reels, shorts, linkedin, twitter")
    return 0


def _ffmpeg_encoders() -> str:
    import subprocess

    try:
        result = subprocess.run(
            [settings.ffmpeg_bin, "-hide_banner", "-encoders"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return result.stdout
    except Exception:
        return ""


def _mmss(seconds: float) -> str:
    total = int(seconds)
    return f"{total // 60}:{total % 60:02d}"


if __name__ == "__main__":
    raise SystemExit(main())
