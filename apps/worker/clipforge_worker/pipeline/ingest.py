"""STAGE 1 — ingest local files, S3 uploads, direct URLs, or YouTube links."""

from __future__ import annotations

import re
import shutil
from pathlib import Path
from urllib.parse import urlparse

import httpx

from .. import storage
from ..config import settings
from ..ffmpeg_utils import FFmpegError, probe, require_ffmpeg
from ..logging import get_logger
from ..schemas import MediaInfo

log = get_logger(__name__)

YOUTUBE_RE = re.compile(
    r"^https?://(www\.)?(youtube\.com/(watch\?|shorts/|embed/)|youtu\.be/)", re.IGNORECASE
)


def is_youtube(url: str) -> bool:
    return bool(YOUTUBE_RE.match(url.strip()))


def is_url(value: str) -> bool:
    try:
        parsed = urlparse(value)
        return parsed.scheme in ("http", "https")
    except ValueError:
        return False


def ingest(
    source: str,
    workdir: str | Path,
    project_id: str | None = None,
    s3_key: str | None = None,
    progress=None,
) -> MediaInfo:
    """Resolve any supported source to a local file and ffprobe it."""
    require_ffmpeg()
    workdir = Path(workdir)
    workdir.mkdir(parents=True, exist_ok=True)

    if s3_key:
        suffix = Path(s3_key).suffix or ".mp4"
        target = workdir / f"source{suffix}"
        _emit(progress, 0.05, "Downloading upload from object storage")
        storage.download_file(s3_key, target)
        path = target
    elif is_youtube(source):
        _emit(progress, 0.02, "Downloading from YouTube with yt-dlp")
        path = download_youtube(source, workdir)
    elif is_url(source):
        _emit(progress, 0.02, "Downloading source URL")
        path = download_direct(source, workdir)
    else:
        path = Path(source)
        if not path.exists():
            raise FileNotFoundError(f"Source not found: {source}")
        if path.parent.resolve() != workdir.resolve():
            target = workdir / f"source{path.suffix or '.mp4'}"
            if not target.exists() or target.stat().st_size != path.stat().st_size:
                shutil.copy2(path, target)
            path = target

    _emit(progress, 0.1, "Probing media")
    info = probe(path)
    if info.duration <= 0:
        raise FFmpegError("Could not determine video duration.")
    if info.duration > settings.max_source_duration_seconds:
        raise FFmpegError(
            f"Source is {info.duration / 3600:.1f}h; the limit is "
            f"{settings.max_source_duration_seconds / 3600:.0f}h."
        )
    info.path = str(path)
    log.info(
        "ingested %s — %.1fs, %sx%s @ %sfps, audio=%s",
        path.name, info.duration, info.width, info.height, info.fps, info.has_audio,
    )
    return info


def youtube_format_selector(max_height: int) -> str:
    """Prefer HLS (``m3u8``) streams.

    YouTube's direct HTTPS video URLs increasingly require a PO token and
    answer without one with ``HTTP 403``. The HLS variants for the same video
    still play, so asking yt-dlp for them first is the difference between a
    working import and a dead end. The later clauses keep older or non-YouTube
    extractors working.
    """
    limit = max(144, int(max_height))
    return (
        f"bestvideo[height<={limit}][protocol^=m3u8][vcodec^=avc]+bestaudio[protocol^=m3u8]/"
        f"bestvideo[height<={limit}][protocol^=m3u8]+bestaudio[protocol^=m3u8]/"
        f"bestvideo[height<={limit}][ext=mp4]+bestaudio[ext=m4a]/"
        f"best[height<={limit}][ext=mp4]/best[height<={limit}]/best"
    )


def download_youtube(url: str, workdir: Path) -> Path:
    try:
        import yt_dlp  # type: ignore
        from yt_dlp.utils import DownloadError  # type: ignore
    except ImportError as exc:
        raise RuntimeError("yt-dlp is not installed. Run `pip install yt-dlp`.") from exc

    # A previous attempt can leave a merged file or a `.part` behind. Start
    # clean so the final glob cannot pick a half-downloaded video.
    for stale in workdir.glob("source.*"):
        if stale.is_file():
            stale.unlink(missing_ok=True)

    output = workdir / "source.%(ext)s"

    def hook(data: dict) -> None:
        if data.get("status") == "downloading":
            total = data.get("total_bytes") or data.get("total_bytes_estimate") or 0
            downloaded = data.get("downloaded_bytes") or 0
            if total:
                log.debug("yt-dlp %.1f%%", downloaded / total * 100)
        elif data.get("status") == "finished":
            log.info("yt-dlp download finished")

    options = {
        "outtmpl": str(output),
        "format": youtube_format_selector(settings.ytdlp_max_height),
        "merge_output_format": "mp4",
        # Without this, yt-dlp shells out to a bare `ffmpeg` on PATH. On this
        # machine that alias is blocked by Application Control; the bundled
        # binary is the one the rest of the pipeline already uses.
        "ffmpeg_location": settings.ffmpeg_bin,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "progress_hooks": [hook],
        "retries": 5,
        "fragment_retries": 5,
        "socket_timeout": 30,
    }
    if settings.ytdlp_cookies_file:
        options["cookiefile"] = settings.ytdlp_cookies_file
    if settings.ytdlp_cookies_from_browser:
        options["cookiesfrombrowser"] = (settings.ytdlp_cookies_from_browser,)

    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.download([url])
    except DownloadError as exc:
        message = str(exc).replace("ERROR: ", "").strip()
        if "403" in message or "Forbidden" in message:
            raise RuntimeError(
                "YouTube refused this download (HTTP 403). Update yt-dlp, or export fresh "
                "browser cookies and set YTDLP_COOKIES_FILE (or YTDLP_COOKIES_FROM_BROWSER)."
            ) from exc
        raise RuntimeError(message) from exc

    candidates = [
        path
        for path in workdir.glob("source.*")
        if path.is_file() and path.suffix.lower() in {".mp4", ".mkv", ".webm", ".mov", ".m4a"}
    ]
    if not candidates:
        raise RuntimeError("yt-dlp finished but produced no playable file.")
    return max(candidates, key=lambda path: path.stat().st_size)


def download_direct(url: str, workdir: Path) -> Path:
    suffix = Path(urlparse(url).path).suffix or ".mp4"
    target = workdir / f"source{suffix}"
    with httpx.stream("GET", url, follow_redirects=True, timeout=120) as response:
        response.raise_for_status()
        with target.open("wb") as handle:
            for chunk in response.iter_bytes(1024 * 1024):
                handle.write(chunk)
    return target


def _emit(progress, fraction: float, message: str) -> None:
    log.info(message)
    if progress:
        progress(fraction, message)
