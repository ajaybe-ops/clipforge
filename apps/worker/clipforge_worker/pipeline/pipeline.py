"""End-to-end CLI pipeline that does not require Postgres, Redis or the web app."""

from __future__ import annotations

import json
import re
import shutil
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from ..compat import UTC
from ..config import settings
from ..logging import get_logger
from ..schemas import MediaInfo, Transcript
from .detect import detect_moments
from .ingest import ingest
from .render import render_clip
from .thumbs import make_thumbnails
from .transcribe import transcribe, transcript_stats

log = get_logger(__name__)

STAGES = [
    ("ingest", 0.08),
    ("transcribe", 0.40),
    ("detect", 0.52),
    ("render", 0.86),
    ("thumbnails", 1.0),
]


@dataclass
class PipelineOptions:
    outdir: Path
    workdir: Path
    style: str = "hormozi"
    preset: str = "tiktok"
    clip_limit: int | None = None
    mock_transcribe: bool = False
    mock_llm: bool = False
    keep_temp: bool = False
    title: str | None = None


@dataclass
class PipelineResult:
    media: MediaInfo
    transcript: Transcript
    clips: list[dict] = field(default_factory=list)
    manifest_path: str = ""

    def manifest(self) -> dict:
        return {
            "app": "ClipForge",
            "version": "0.1.0",
            "created_at": datetime.now(UTC).isoformat(),
            "source": self.media.path,
            "media": self.media.model_dump(),
            "transcript": transcript_stats(self.transcript),
            "clips": self.clips,
        }


def run_pipeline(
    source: str,
    options: PipelineOptions,
    on_event=None,
    s3_key: str | None = None,
) -> PipelineResult:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    options.outdir.mkdir(parents=True, exist_ok=True)
    options.workdir.mkdir(parents=True, exist_ok=True)
    (options.outdir / "clips").mkdir(exist_ok=True)
    (options.outdir / "thumbnails").mkdir(exist_ok=True)
    (options.outdir / "captions").mkdir(exist_ok=True)

    if options.mock_llm:
        settings.llm_backend = "heuristic"

    emit = _emitter(on_event)

    emit("ingest", 0.01, "Ingesting source")
    media = ingest(
        source,
        options.workdir,
        s3_key=s3_key,
        progress=lambda fraction, message: emit("ingest", 0.01 + fraction * 0.07, message),
    )

    emit("transcribe", 0.08, "Starting transcription")
    transcript = transcribe(
        media,
        options.workdir,
        progress=lambda fraction, message: emit("transcribe", 0.08 + fraction * 0.32, message),
        mock=options.mock_transcribe,
    )
    (options.outdir / "transcript.json").write_text(
        transcript.model_dump_json(indent=2), encoding="utf-8"
    )

    emit("detect", 0.40, "Detecting viral moments")
    candidates = detect_moments(
        transcript,
        media.duration,
        media_path=media.path,
        progress=lambda fraction, message: emit("detect", 0.40 + fraction * 0.12, message),
    )
    if options.clip_limit:
        candidates = candidates[: options.clip_limit]
    if not candidates:
        raise RuntimeError("No clip candidates passed the quality threshold.")

    result = PipelineResult(media=media, transcript=transcript)
    total = len(candidates)
    for index, candidate in enumerate(candidates, start=1):
        clip_id = f"clip-{index:02d}"
        slug = _slug(candidate.title) or f"clip-{index:02d}"
        stage_base = 0.52 + (index - 1) / total * 0.34
        span = 0.34 / total
        emit("render", stage_base, f"Rendering clip {index}/{total}: {candidate.title}")
        render = render_clip(
            media,
            transcript,
            candidate,
            clip_id=clip_id,
            workdir=options.workdir,
            style=options.style,
            export_preset=options.preset,
            progress=lambda fraction, message, base=stage_base, width=span: emit(
                "render", base + fraction * width * 0.82, message
            ),
        )

        final_video = options.outdir / "clips" / f"{index:02d}-{slug}.mp4"
        shutil.copy2(render.video_path, final_video)
        if render.caption_path:
            shutil.copy2(
                render.caption_path, options.outdir / "captions" / f"{index:02d}-{slug}.ass"
            )
        srt = Path(render.caption_path).with_suffix(".srt") if render.caption_path else None
        if srt and srt.exists():
            shutil.copy2(srt, options.outdir / "captions" / f"{index:02d}-{slug}.srt")

        emit("thumbnails", stage_base + span * 0.86, f"Creating thumbnails {index}/{total}")
        thumbs = make_thumbnails(
            media,
            candidate.start,
            candidate.end,
            candidate.hook_line,
            int(candidate.overall),
            clip_id,
            options.workdir,
            progress=lambda fraction, message, base=stage_base, width=span: emit(
                "thumbnails", base + width * (0.86 + fraction * 0.14), message
            ),
        )
        thumb_paths = []
        for thumb in thumbs:
            target = options.outdir / "thumbnails" / f"{index:02d}-{slug}-{thumb.variant + 1}.jpg"
            shutil.copy2(thumb.path, target)
            thumb_paths.append(str(target))

        result.clips.append(
            {
                "rank": index,
                "id": clip_id,
                "title": candidate.title,
                "hook_line": candidate.hook_line,
                "start": candidate.start,
                "end": candidate.end,
                "duration": candidate.duration,
                "overall": candidate.overall,
                "scores": candidate.score.model_dump(),
                "reasoning": candidate.reasoning,
                "source": candidate.source,
                "video": str(final_video),
                "thumbnails": thumb_paths,
                "caption_style": options.style,
                "export_preset": options.preset,
                "render_ms": render.render_ms,
            }
        )

    manifest_path = options.outdir / "manifest.json"
    result.manifest_path = str(manifest_path)
    manifest_path.write_text(json.dumps(result.manifest(), indent=2, default=str), encoding="utf-8")
    emit("complete", 1.0, f"Done · {len(result.clips)} clips in {options.outdir}")
    if not options.keep_temp:
        for leftover in options.workdir.glob("*.wav"):
            leftover.unlink(missing_ok=True)
    return result


def _slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:48]


def _emitter(callback):
    if callback is None:
        return lambda stage, fraction, message: log.info("[%s %3.0f%%] %s", stage, fraction * 100, message)

    def emit(stage: str, fraction: float, message: str) -> None:
        callback(stage, max(0.0, min(1.0, fraction)), message)

    return emit
