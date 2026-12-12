"""FFmpeg/ffprobe helpers. Everything runs locally; no cloud APIs."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from collections.abc import Callable
from pathlib import Path

from .config import settings
from .logging import get_logger
from .schemas import MediaInfo

log = get_logger(__name__)


class FFmpegError(RuntimeError):
    pass


def ffmpeg_available() -> bool:
    return bool(shutil.which(settings.ffmpeg_bin))


def require_ffmpeg() -> None:
    if not ffmpeg_available():
        raise FFmpegError(
            "FFmpeg was not found. Install it (https://ffmpeg.org/download.html) or run "
            "`docker compose up`, which bundles FFmpeg in the worker image."
        )


def run(cmd: list[str], timeout: int = 3600, cwd: str | Path | None = None) -> str:
    log.debug("$ %s", " ".join(cmd))
    process = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=str(cwd) if cwd else None,
    )
    if process.returncode != 0:
        tail = (process.stderr or process.stdout or "")[-4000:]
        raise FFmpegError(f"Command failed ({process.returncode}): {' '.join(cmd)}\n{tail}")
    return process.stdout


def run_with_progress(
    cmd: list[str],
    duration: float,
    on_progress: Callable[[float], None] | None = None,
    timeout: int = 7200,
) -> None:
    """Stream ffmpeg -progress output and report 0..1 of the *clip* duration."""
    full_cmd = [cmd[0], "-hide_banner", "-nostdin", "-progress", "pipe:1", "-loglevel", "error", *cmd[1:]]
    log.debug("$ %s", " ".join(full_cmd))
    process = subprocess.Popen(
        full_cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    assert process.stdout is not None
    try:
        for line in process.stdout:
            if not line:
                continue
            if line.startswith("out_time_ms=") and on_progress and duration > 0:
                raw = line.strip().split("=", 1)[1]
                if raw.isdigit():
                    on_progress(min(0.999, (int(raw) / 1_000_000) / duration))
            if line.startswith("progress=end") and on_progress:
                on_progress(1.0)
        process.wait(timeout=timeout)
    except subprocess.TimeoutExpired as exc:
        process.kill()
        raise FFmpegError(f"ffmpeg timed out after {timeout}s") from exc
    if process.returncode != 0:
        stderr = process.stderr.read() if process.stderr else ""
        raise FFmpegError(f"ffmpeg failed ({process.returncode}):\n{stderr[-4000:]}")


def probe(path: str | Path) -> MediaInfo:
    require_ffmpeg()
    if shutil.which(settings.ffprobe_bin):
        try:
            return _probe_ffprobe(path)
        except (OSError, FFmpegError) as exc:
            # Windows can expose an ffprobe execution alias that Application
            # Control blocks (WinError 4551). PyAV reads the same file without a
            # child process, so a broken ffprobe must not fail ingestion.
            log.warning("ffprobe failed (%s); probing %s with PyAV", exc, path)
    else:
        log.debug("ffprobe not found; probing %s with PyAV", path)
    return _probe_pyav(path)


def _probe_ffprobe(path: str | Path) -> MediaInfo:
    raw = run(
        [
            settings.ffprobe_bin,
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
        ],
        timeout=120,
    )
    data = json.loads(raw)
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not video:
        raise FFmpegError("No video stream found in source file.")
    duration = float(data.get("format", {}).get("duration") or video.get("duration") or 0)
    fps = _parse_fps(video.get("avg_frame_rate") or video.get("r_frame_rate") or "30/1")
    width = int(video.get("width") or 0)
    height = int(video.get("height") or 0)
    # Handle phone footage with rotation metadata.
    rotation = 0
    for side_data in video.get("side_data_list", []) or []:
        if "rotation" in side_data:
            rotation = abs(int(side_data["rotation"]))
    if rotation in (90, 270):
        width, height = height, width
    return MediaInfo(
        path=str(path),
        duration=duration,
        width=width,
        height=height,
        fps=fps,
        has_audio=audio is not None,
        video_codec=video.get("codec_name", ""),
        audio_codec=(audio or {}).get("codec_name", ""),
        size_bytes=int(data.get("format", {}).get("size") or 0),
    )


def _probe_pyav(path: str | Path) -> MediaInfo:
    """Probe without ffprobe. PyAV bundles FFmpeg's demuxers in the wheel."""
    try:
        import av  # type: ignore
    except ImportError as exc:
        raise FFmpegError(
            "Neither ffprobe nor PyAV is available. Install FFmpeg (which ships "
            "ffprobe) or `pip install av` for the Docker-free path."
        ) from exc

    try:
        with av.open(str(path)) as container:
            video = next((s for s in container.streams if s.type == "video"), None)
            audio = next((s for s in container.streams if s.type == "audio"), None)
            if video is None:
                raise FFmpegError("No video stream found in source file.")
            duration = float(container.duration / av.time_base) if container.duration else 0.0
            if duration <= 0 and video.duration and video.time_base:
                duration = float(video.duration * video.time_base)
            fps = float(video.average_rate) if video.average_rate else 30.0
            width = int(video.codec_context.width or 0)
            height = int(video.codec_context.height or 0)
            try:
                rotation = abs(int(video.metadata.get("rotate", 0)))
            except (TypeError, ValueError):
                rotation = 0
            if rotation in (90, 270):
                width, height = height, width
            return MediaInfo(
                path=str(path),
                duration=round(duration, 3),
                width=width,
                height=height,
                fps=round(fps, 3) or 30.0,
                has_audio=audio is not None,
                video_codec=video.codec_context.name or "",
                audio_codec=audio.codec_context.name if audio else "",
                size_bytes=Path(path).stat().st_size,
            )
    except FFmpegError:
        raise
    except Exception as exc:
        raise FFmpegError(f"Could not read media with PyAV: {exc}") from exc


def _parse_fps(value: str) -> float:
    try:
        if "/" in value:
            numerator, denominator = value.split("/", 1)
            denominator_f = float(denominator) or 1.0
            return round(float(numerator) / denominator_f, 3)
        return round(float(value), 3)
    except Exception:
        return 30.0


def extract_audio(source: str | Path, target: str | Path) -> Path:
    require_ffmpeg()
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            settings.ffmpeg_bin,
            "-hide_banner",
            "-y",
            "-i",
            str(source),
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            str(target),
        ]
    )
    if not target.exists() or target.stat().st_size < 1024:
        raise FFmpegError("Audio extraction produced an empty WAV. Does the video have audio?")
    return target


def extract_frame(source: str | Path, timestamp: float, target: str | Path, width: int = 1280) -> Path:
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            settings.ffmpeg_bin,
            "-hide_banner",
            "-y",
            "-ss",
            f"{max(0.0, timestamp):.3f}",
            "-i",
            str(source),
            "-frames:v",
            "1",
            "-vf",
            f"scale={width}:-2",
            "-q:v",
            "2",
            str(target),
        ]
    )
    return target


def escape_filter_path(path: str | Path) -> str:
    """Escape a Windows or POSIX path for use inside an FFmpeg filtergraph."""
    value = str(path).replace("\\", "/")
    value = value.replace(":", "\\:").replace("'", "\\'")
    value = value.replace("[", "\\[").replace("]", "\\]").replace(",", "\\,")
    return value


def build_encode_args(encoder: str | None = None) -> list[str]:
    encoder = encoder or settings.resolved_encoder()
    if encoder == "h264_nvenc":
        # NVENC uses -cq instead of -crf; p4 = balanced quality/speed.
        return [
            "-c:v",
            "h264_nvenc",
            "-preset",
            "p4",
            "-tune",
            "hq",
            "-rc",
            "vbr",
            "-cq",
            str(settings.render_crf),
            "-b:v",
            "0",
            "-pix_fmt",
            "yuv420p",
        ]
    if encoder == "h264_videotoolbox":
        return [
            "-c:v",
            "h264_videotoolbox",
            "-q:v",
            str(max(40, 100 - settings.render_crf * 2)),
            "-pix_fmt",
            "yuv420p",
        ]
    return [
        "-c:v",
        "libx264",
        "-preset",
        settings.render_preset,
        "-crf",
        str(settings.render_crf),
        "-profile:v",
        "high",
        "-pix_fmt",
        "yuv420p",
    ]


_ASS_TIME = re.compile(r"(\d+):(\d{2}):(\d{2})\.(\d{2})")


def parse_ass_time(value: str) -> float:
    match = _ASS_TIME.search(value)
    if not match:
        raise ValueError(f"Bad ASS timestamp: {value}")
    hours, minutes, seconds, centis = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + int(seconds) + int(centis) / 100
