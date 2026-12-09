"""STAGE 4 — FFmpeg render: 1080x1920, face-aware crop, burned ASS captions."""

from __future__ import annotations

import time
from pathlib import Path

from ..config import settings
from ..ffmpeg_utils import (
    build_encode_args,
    escape_filter_path,
    require_ffmpeg,
    run_with_progress,
)
from ..logging import get_logger
from ..schemas import Candidate, MediaInfo, RenderResult, Transcript
from .captions import build_srt, write_ass
from .reframe import plan_crop

log = get_logger(__name__)

PRESET_LIMITS = {
    "tiktok": 600,
    "reels": 90,
    "shorts": 180,
    "linkedin": 600,
    "twitter": 140,
}


def render_clip(
    media: MediaInfo,
    transcript: Transcript,
    candidate: Candidate,
    clip_id: str,
    workdir: str | Path,
    style: str = "hormozi",
    export_preset: str = "tiktok",
    progress=None,
) -> RenderResult:
    require_ffmpeg()
    workdir = Path(workdir)
    workdir.mkdir(parents=True, exist_ok=True)

    duration = min(candidate.duration, PRESET_LIMITS.get(export_preset, settings.clip_max_seconds))
    start = candidate.start
    end = start + duration
    words = transcript.words_between(start - 0.05, end + 0.15)

    _emit(progress, 0.02, "Planning vertical reframe")
    crop = plan_crop(media, start, end)
    log.info("reframe mode=%s dynamic=%s", crop.mode, crop.dynamic)

    filters = [crop.filter_prefix, "setsar=1", f"fps={settings.render_fps}"]
    ass_path: Path | None = None
    if settings.burn_captions and words:
        ass_path = workdir / f"{clip_id}.ass"
        write_ass(words, start, ass_path, style=style)
        filters.append(f"ass=filename='{escape_filter_path(ass_path)}'")
        (workdir / f"{clip_id}.srt").write_text(build_srt(words, offset=start), encoding="utf-8")

    video_filter = ",".join(filters)
    output = workdir / f"{clip_id}.mp4"

    cmd: list[str] = [settings.ffmpeg_bin, "-y"]
    cmd += ["-ss", f"{start:.3f}", "-t", f"{duration:.3f}", "-i", media.path]
    if not media.has_audio:
        cmd += [
            "-f",
            "lavfi",
            "-t",
            f"{duration:.3f}",
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=48000",
        ]
    cmd += ["-map", "0:v:0"]
    cmd += ["-map", "0:a:0?"] if media.has_audio else ["-map", "1:a:0"]
    cmd += ["-vf", video_filter]
    cmd += build_encode_args()
    cmd += ["-r", str(settings.render_fps)]
    cmd += ["-c:a", "aac", "-b:a", settings.audio_bitrate, "-ar", "48000", "-ac", "2"]
    if media.has_audio and settings.loudness_normalize:
        cmd += ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"]
    cmd += [
        "-t",
        f"{duration:.3f}",
        "-shortest",
        "-movflags",
        "+faststart",
        "-metadata",
        f"title={candidate.title[:120]}",
        "-metadata",
        "comment=Made with ClipForge (free forever, no watermark)",
        "-threads",
        "0",
        str(output),
    ]

    _emit(progress, 0.08, f"Rendering {duration:.0f}s vertical clip")
    started = time.perf_counter()
    run_with_progress(cmd, duration, on_progress=lambda value: _emit(progress, 0.08 + value * 0.9, "Rendering"))
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    if not output.exists() or output.stat().st_size < 1024:
        raise RuntimeError("Render produced an empty file")
    _emit(progress, 0.99, f"Clip rendered in {elapsed_ms / 1000:.1f}s")
    log.info(
        "rendered %s in %.1fs (%.2fx realtime)",
        output.name,
        elapsed_ms / 1000,
        duration / max(0.001, elapsed_ms / 1000),
    )
    return RenderResult(
        clip_id=clip_id,
        video_path=str(output),
        duration=duration,
        width=settings.render_width,
        height=settings.render_height,
        render_ms=elapsed_ms,
        caption_path=str(ass_path) if ass_path else None,
    )


def _emit(progress, fraction: float, message: str) -> None:
    if progress:
        progress(min(1.0, fraction), message)
