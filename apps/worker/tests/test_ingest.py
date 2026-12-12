from pathlib import Path

import pytest

from clipforge_worker import ffmpeg_utils
from clipforge_worker.config import settings
from clipforge_worker.pipeline.ingest import download_youtube, youtube_format_selector
from clipforge_worker.schemas import MediaInfo


def test_youtube_selector_prefers_hls_and_respects_height():
    selector = youtube_format_selector(720)
    assert "[protocol^=m3u8]" in selector
    assert "[height<=720]" in selector
    assert selector.index("m3u8") < selector.index("best[height<=720]")


def test_probe_falls_back_to_pyav_when_ffprobe_is_blocked(monkeypatch, tmp_path: Path):
    media = MediaInfo(path=str(tmp_path / "source.mp4"), duration=12, width=1080, height=1920)
    monkeypatch.setattr(ffmpeg_utils, "require_ffmpeg", lambda: None)
    monkeypatch.setattr(ffmpeg_utils.shutil, "which", lambda _: "ffprobe.exe")
    monkeypatch.setattr(
        ffmpeg_utils,
        "_probe_ffprobe",
        lambda _: (_ for _ in ()).throw(OSError("blocked by Application Control")),
    )
    monkeypatch.setattr(ffmpeg_utils, "_probe_pyav", lambda _: media)

    assert ffmpeg_utils.probe(tmp_path / "source.mp4") is media


def test_download_youtube_uses_bundled_ffmpeg_and_cleans_stale_files(
    monkeypatch, tmp_path: Path
):
    import yt_dlp

    stale = tmp_path / "source.part"
    stale.write_bytes(b"partial")
    captured: dict[str, object] = {}

    class FakeYDL:
        def __init__(self, options):
            captured.update(options)

        def __enter__(self):
            return self

        def __exit__(self, *exc_info):
            return False

        def download(self, _urls):
            (tmp_path / "source.mp4").write_bytes(b"finished")

    monkeypatch.setattr(yt_dlp, "YoutubeDL", FakeYDL)

    result = download_youtube("https://youtu.be/dQw4w9WgXcQ", tmp_path)

    assert result == tmp_path / "source.mp4"
    assert not stale.exists()
    assert captured["ffmpeg_location"] == settings.ffmpeg_bin
    assert "m3u8" in str(captured["format"])


def test_download_youtube_turns_403_into_actionable_error(monkeypatch, tmp_path: Path):
    import yt_dlp
    from yt_dlp.utils import DownloadError

    class FakeYDL:
        def __init__(self, _options):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *exc_info):
            return False

        def download(self, _urls):
            raise DownloadError("ERROR: unable to download video data: HTTP Error 403: Forbidden")

    monkeypatch.setattr(yt_dlp, "YoutubeDL", FakeYDL)

    with pytest.raises(RuntimeError, match="HTTP 403.*YTDLP_COOKIES"):
        download_youtube("https://youtu.be/dQw4w9WgXcQ", tmp_path)
