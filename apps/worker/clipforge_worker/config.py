"""Typed runtime configuration. Every setting has a free/open-source default."""

from __future__ import annotations

import os
import shutil
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # core
    app_env: str = "development"
    app_name: str = "ClipForge"
    database_url: str = "postgresql://clipforge:clipforge@localhost:5432/clipforge"
    redis_url: str = "redis://localhost:6379/0"
    data_dir: Path = Path("./data")
    max_source_duration_seconds: int = 7200
    worker_api_token: str = "change-me-in-production"
    worker_concurrency: int = 2
    cors_origins: str = "http://clipforge.localhost:4317"
    api_rate_limit_per_minute: int = 120

    # storage
    # "s3" (MinIO/AWS) or "local" (a plain directory, used by the Docker-free dev path).
    storage_backend: str = "s3"
    local_storage_dir: Path = Path("./.dev/storage")
    public_base_url: str = "http://clipforge.localhost:4317"
    s3_endpoint: str = "http://localhost:9000"
    s3_public_endpoint: str = "http://localhost:9000"
    s3_access_key: str = "clipforge"
    s3_secret_key: str = "clipforge-secret"
    s3_bucket: str = "clipforge"
    s3_region: str = "us-east-1"
    s3_force_path_style: bool = True

    # transcription
    # auto: faster-whisper when importable, otherwise Vosk when a model is
    # present, otherwise a clear error. Override with "vosk" or "whisper".
    transcribe_backend: str = "auto"
    whisper_model: str = "large-v3"
    whisper_device: str = "auto"
    whisper_compute_type: str = "auto"
    whisper_beam_size: int = 5
    whisper_language: str = ""
    vosk_model_path: str = ""

    # task runner: false = Celery + Redis (Docker), true = run tasks inline.
    task_always_eager: bool = False

    # LLM
    llm_backend: str = "ollama"  # ollama | openai | heuristic
    llm_fallback_heuristic: bool = True
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"
    llm_timeout_seconds: int = 180
    llm_batch_size: int = 4
    openai_base_url: str = ""
    openai_api_key: str = ""
    openai_model: str = ""

    # candidate windows
    clip_min_seconds: int = 15
    clip_max_seconds: int = 60
    candidate_window_seconds: int = 45
    candidate_overlap_seconds: int = 15
    max_clips_per_hour: int = 12
    min_clips: int = 4

    # render
    ffmpeg_bin: str = "ffmpeg"
    ffprobe_bin: str = "ffprobe"
    video_encoder: str = "auto"
    render_width: int = 1080
    render_height: int = 1920
    render_fps: int = 30
    render_crf: int = 20
    render_preset: str = "medium"
    audio_bitrate: str = "192k"
    loudness_normalize: bool = True
    brand_color: str = "#FF4D1A"
    default_caption_style: str = "hormozi"
    caption_font_dir: str = ""
    emoji_injection: bool = True
    burn_captions: bool = True

    # reframe
    reframe_mode: str = "center"  # center | face
    reframe_sample_interval: float = 0.35
    reframe_smoothing: float = 0.75

    # thumbnails
    thumbnail_provider: str = "pillow"
    thumbnail_count: int = 3
    thumbnail_width: int = 1080
    thumbnail_height: int = 1920
    comfyui_url: str = "http://localhost:8188"
    comfyui_workflow: str = "../infra/comfyui/flux_schnell_img2img.json"
    comfyui_timeout_seconds: int = 240

    # diarization
    diarization_backend: str = "noop"
    hf_token: str = ""

    # youtube
    ytdlp_cookies_file: str = ""
    ytdlp_cookies_from_browser: str = ""
    ytdlp_max_height: int = 1080

    # webhooks
    webhook_timeout_seconds: int = 10

    # ── derived helpers ──────────────────────────────────────
    @property
    def projects_dir(self) -> Path:
        path = self.data_dir / "projects"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def project_dir(self, project_id: str) -> Path:
        path = self.projects_dir / project_id
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def whisper_runtime(self) -> tuple[str, str]:
        """Return (device, compute_type), auto-detecting CUDA."""
        device = self.whisper_device
        compute = self.whisper_compute_type
        if device == "auto":
            device = "cuda" if _cuda_available() else "cpu"
        if compute == "auto":
            compute = "float16" if device == "cuda" else "int8"
        return device, compute

    def resolved_encoder(self) -> str:
        if self.video_encoder != "auto":
            return self.video_encoder
        if shutil.which(self.ffmpeg_bin) and "nvenc" in _ffmpeg_encoders(self.ffmpeg_bin):
            return "h264_nvenc"
        return "libx264"


@lru_cache(maxsize=1)
def _cuda_available() -> bool:
    try:
        import ctranslate2  # type: ignore

        return ctranslate2.get_cuda_device_count() > 0
    except Exception:
        pass
    if os.environ.get("CUDA_VISIBLE_DEVICES") not in (None, "", "-1"):
        return True
    return False


@lru_cache(maxsize=2)
def _ffmpeg_encoders(binary: str) -> str:
    import subprocess

    try:
        result = subprocess.run(
            [binary, "-hide_banner", "-encoders"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return result.stdout
    except Exception:
        return ""


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
