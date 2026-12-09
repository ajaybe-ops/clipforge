"""Object storage with an internal endpoint (containers) and a public endpoint (browser)."""

from __future__ import annotations

import mimetypes
from pathlib import Path

import boto3
from botocore.client import Config
from botocore.exceptions import BotoCoreError, ClientError

from .config import settings
from .logging import get_logger

log = get_logger(__name__)

_client = None


def client():
    global _client
    if _client is None:
        _client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key,
            region_name=settings.s3_region,
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path" if settings.s3_force_path_style else "auto"},
            ),
        )
    return _client


def ensure_bucket() -> None:
    try:
        client().head_bucket(Bucket=settings.s3_bucket)
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in {"404", "NoSuchBucket", "NotFound"}:
            client().create_bucket(Bucket=settings.s3_bucket)
        else:
            raise


def upload_file(local_path: str | Path, key: str, content_type: str | None = None) -> str:
    path = Path(local_path)
    if not path.exists():
        raise FileNotFoundError(path)
    guessed = content_type or mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    try:
        client().upload_file(
            str(path),
            settings.s3_bucket,
            key,
            ExtraArgs={"ContentType": guessed, "CacheControl": "public, max-age=31536000"},
        )
    except (BotoCoreError, ClientError) as exc:
        raise RuntimeError(f"Upload to object storage failed for {key}: {exc}") from exc
    log.info("uploaded %s (%.1f MB)", key, path.stat().st_size / 1_048_576)
    return key


def download_file(key: str, target: str | Path) -> Path:
    path = Path(target)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size > 0:
        return path
    try:
        client().download_file(settings.s3_bucket, key, str(path))
    except (BotoCoreError, ClientError) as exc:
        raise RuntimeError(f"Download from object storage failed for {key}: {exc}") from exc
    return path


def presigned_get(key: str, expires: int = 3600, download_name: str | None = None) -> str:
    params = {"Bucket": settings.s3_bucket, "Key": key}
    if download_name:
        safe = download_name.replace('"', "")
        params["ResponseContentDisposition"] = f'attachment; filename="{safe}"'
    return client().generate_presigned_url("get_object", Params=params, ExpiresIn=expires)


def public_url(key: str) -> str | None:
    if not settings.s3_public_endpoint:
        return None
    return f"{settings.s3_public_endpoint.rstrip('/')}/{settings.s3_bucket}/{key}"


def project_key(project_id: str, *parts: str) -> str:
    return "/".join(["projects", project_id, *parts])


def upload_tree(directory: str | Path, project_id: str, subfolder: str) -> list[str]:
    keys: list[str] = []
    for path in sorted(Path(directory).glob("*")):
        if path.is_file():
            key = project_key(project_id, subfolder, path.name)
            keys.append(upload_file(path, key))
    return keys
