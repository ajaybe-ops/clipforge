"""STAGE 5 — thumbnail studio.

Default provider is Pillow: zero downloads, no GPU, still produces three
scroll-stopping 9:16 variants with hook text and a face cutout. No score chip,
no brand strip, no watermark — the poster stays clean enough to publish.
Set THUMBNAIL_PROVIDER=comfyui to use FLUX.1-schnell locally instead.
"""

from __future__ import annotations

import colorsys
import re
from pathlib import Path

import httpx
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageStat

from ..config import settings
from ..ffmpeg_utils import extract_frame
from ..logging import get_logger
from ..schemas import MediaInfo, ThumbnailArtifact

log = get_logger(__name__)

FONT_CANDIDATES = [
    "C:/Windows/Fonts/impact.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/ariblk.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/msttcorefonts/Impact.ttf",
    "/System/Library/Fonts/Supplemental/Impact.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
]


def make_thumbnails(
    media: MediaInfo,
    start: float,
    end: float,
    hook_line: str,
    score: int,
    clip_id: str,
    workdir: str | Path,
    count: int | None = None,
    progress=None,
) -> list[ThumbnailArtifact]:
    workdir = Path(workdir)
    workdir.mkdir(parents=True, exist_ok=True)
    count = count or settings.thumbnail_count
    duration = max(0.5, end - start)
    sample_times = [
        start + duration * fraction
        for fraction in _spread_fractions(count)
    ]

    frames: list[Path] = []
    for index, timestamp in enumerate(sample_times):
        target = workdir / f"{clip_id}_frame_{index}.jpg"
        try:
            extract_frame(media.path, timestamp, target, width=1280)
            if target.exists():
                frames.append(target)
        except Exception as exc:
            log.debug("frame extract failed at %.1fs: %s", timestamp, exc)
    if not frames:
        raise RuntimeError("Could not extract any thumbnail frames")

    ranked = sorted(frames, key=_frame_score, reverse=True)
    if progress:
        progress(0.2, "Frames selected")

    if settings.thumbnail_provider == "comfyui":
        try:
            provider = ComfyUIProvider()
            return provider.generate(
                ranked, hook_line, score, clip_id, workdir, count=count, progress=progress
            )
        except Exception as exc:
            log.warning("ComfyUI thumbnails failed (%s); falling back to Pillow", exc)

    artifacts: list[ThumbnailArtifact] = []
    accents = _accent_palette(settings.brand_color, count)
    for index in range(count):
        frame = ranked[index % len(ranked)]
        accent = accents[index]
        target = workdir / f"{clip_id}_thumb_{index + 1}.jpg"
        compose_thumbnail(
            frame_path=frame,
            output_path=target,
            hook_line=hook_line,
            score=score,
            accent=accent,
            variant=index,
        )
        artifacts.append(
            ThumbnailArtifact(
                variant=index,
                path=str(target),
                prompt=_prompt(hook_line),
                overlay_text=hook_line,
                provider="pillow",
            )
        )
        if progress:
            progress(0.25 + (index + 1) / count * 0.7, f"Thumbnail {index + 1}/{count}")
    return artifacts


def _spread_fractions(count: int) -> list[float]:
    if count <= 1:
        return [0.45]
    return [0.18 + (0.62 * index / (count - 1)) for index in range(count)]


def _accent_palette(base: str, count: int) -> list[str]:
    """Sodium-family tints of BRAND_COLOR, one per variant.

    Keeps every variant inside a single hue so the set reads as one design
    system, while lightness/saturation shifts still give each poster its own
    character.
    """
    value = base.lstrip("#")
    if len(value) == 3:
        value = "".join(char * 2 for char in value)
    try:
        red, green, blue = (int(value[index : index + 2], 16) / 255 for index in (0, 2, 4))
    except (ValueError, IndexError):
        red, green, blue = 1.0, 0.30, 0.10
    hue, saturation, brightness = colorsys.rgb_to_hsv(red, green, blue)
    specs = [
        (saturation, brightness),
        (saturation * 0.78, min(1.0, brightness * 1.04)),
        (min(1.0, saturation * 1.08), brightness * 0.82),
        (saturation * 0.6, min(1.0, brightness * 1.12)),
        (min(1.0, saturation * 1.15), brightness * 0.66),
    ]
    palette: list[str] = []
    for index in range(max(1, count)):
        spec_saturation, spec_brightness = specs[index % len(specs)]
        rr, gg, bb = colorsys.hsv_to_rgb(hue, spec_saturation, spec_brightness)
        palette.append(f"#{round(rr * 255):02X}{round(gg * 255):02X}{round(bb * 255):02X}")
    return palette


def _frame_score(path: Path) -> float:
    try:
        with Image.open(path) as image:
            grayscale = image.convert("L")
            edges = grayscale.filter(ImageFilter.FIND_EDGES)
            sharpness = ImageStat.Stat(edges).var[0]
        face_bonus = _face_area(path) * 2.0
        return sharpness + face_bonus
    except Exception:
        return 0.0


def _face_area(path: Path) -> float:
    try:
        import cv2  # type: ignore
    except ImportError:
        return 0.0
    try:
        cascade = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        image = cv2.imread(str(path))
        if image is None:
            return 0.0
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        faces = cascade.detectMultiScale(gray, 1.12, 5, minSize=(48, 48))
        if len(faces) == 0:
            return 0.0
        _, _, width, height = max(faces, key=lambda rect: rect[2] * rect[3])
        frame_area = image.shape[0] * image.shape[1]
        return (width * height) / max(1, frame_area)
    except Exception:
        return 0.0


def compose_thumbnail(
    frame_path: Path,
    output_path: Path,
    hook_line: str,
    score: int,
    accent: str,
    variant: int = 0,
) -> Path:
    width, height = settings.thumbnail_width, settings.thumbnail_height
    with Image.open(frame_path) as raw:
        base = ImageOps.fit(raw.convert("RGB"), (width, height), method=Image.Resampling.LANCZOS)
    base = _enhance(base)

    # Cinematic darkening so text always reads.
    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for y in range(int(height * 0.42)):
        alpha = int(190 * (1 - y / max(1, height * 0.42)))
        draw.line([(0, y), (width, y)], fill=(0, 0, 0, alpha))
    for y in range(int(height * 0.72), height):
        alpha = int(215 * ((y - height * 0.72) / (height * 0.28)))
        draw.line([(0, y), (width, y)], fill=(0, 0, 0, alpha))
    base = Image.alpha_composite(base.convert("RGBA"), overlay)

    title_font = _font(int(width * 0.095))

    text_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    text_draw = ImageDraw.Draw(text_layer)
    hook = _clean_hook(hook_line)
    lines = _wrap(hook, max_chars=17, max_lines=4)
    text_y = int(height * 0.08)
    accent_rgb = _hex(accent)
    for index, line in enumerate(lines):
        color = accent_rgb if index == 0 else (255, 255, 255)
        bbox = text_draw.textbbox((0, 0), line, font=title_font, stroke_width=10)
        line_width = bbox[2] - bbox[0]
        x = (width - line_width) // 2
        text_draw.text(
            (x, text_y),
            line,
            font=title_font,
            fill=color,
            stroke_width=10,
            stroke_fill=(0, 0, 0),
        )
        text_y += int((bbox[3] - bbox[1]) * 1.28)

    # Poster stays clean: headline plus an optional accent ring around the face.
    # No score pill and no brand strip — anything burned in here ships to the
    # platform, so it must earn its pixels as content, not as branding.
    if variant in (1, 2):
        face = _face_cutout(frame_path, int(width * 0.38))
        if face:
            ring = Image.new("RGBA", (face.width + 14, face.height + 14), (0, 0, 0, 0))
            ring_draw = ImageDraw.Draw(ring)
            ring_draw.ellipse((0, 0, ring.width, ring.height), fill=accent_rgb + (255,))
            ring.paste(face, (7, 7), face)
            px = width - ring.width - 40 if variant == 1 else 40
            py = int(height * 0.5)
            text_layer.alpha_composite(ring, (px, py))

    result = Image.alpha_composite(base, text_layer).convert("RGB")
    result.save(output_path, "JPEG", quality=92, optimize=True)
    log.debug("thumbnail saved %s", output_path)
    return output_path


def _enhance(image: Image.Image) -> Image.Image:
    from PIL import ImageEnhance

    image = ImageEnhance.Contrast(image).enhance(1.06)
    image = ImageEnhance.Color(image).enhance(1.1)
    return image


def _face_cutout(frame_path: Path, size: int) -> Image.Image | None:
    try:
        import cv2  # type: ignore
    except ImportError:
        return None
    try:
        cascade = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        array = cv2.imread(str(frame_path))
        if array is None:
            return None
        gray = cv2.cvtColor(array, cv2.COLOR_BGR2GRAY)
        faces = cascade.detectMultiScale(gray, 1.12, 5, minSize=(60, 60))
        if len(faces) == 0:
            return None
        x, y, w, h = max(faces, key=lambda rect: rect[2] * rect[3])
        pad = int(w * 0.38)
        y0 = max(0, y - pad)
        x0 = max(0, x - pad)
        y1 = min(array.shape[0], y + h + pad)
        x1 = min(array.shape[1], x + w + pad)
        crop = Image.fromarray(cv2.cvtColor(array[y0:y1, x0:x1], cv2.COLOR_BGR2RGB))
        crop = ImageOps.fit(crop, (size, size), method=Image.Resampling.LANCZOS)
        mask = Image.new("L", (size, size), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
        crop.putalpha(mask)
        return crop
    except Exception:
        return None


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    return ImageFont.load_default()


def _wrap(text: str, max_chars: int, max_lines: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        trial = f"{current} {word}".strip()
        if len(trial) > max_chars and current:
            lines.append(current)
            current = word
        else:
            current = trial
        if len(lines) >= max_lines:
            break
    if current and len(lines) < max_lines:
        lines.append(current)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
    return [line.upper() for line in lines] or ["WATCH THIS"]


def _clean_hook(hook: str) -> str:
    clean = re.sub(r"[#*_`]", "", hook).strip()
    clean = re.sub(r"\s+", " ", clean)
    return clean[:110] or "Watch this"


def _duration_label(score: int) -> str:
    if score >= 85:
        return "TOP PICK"
    if score >= 70:
        return "STRONG HOOK"
    return "WORTH POSTING"


def _hex(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    if len(value) != 6:
        return (255, 77, 26)
    return tuple(int(value[index : index + 2], 16) for index in (0, 2, 4))  # type: ignore


def _prompt(hook_line: str) -> str:
    return (
        f"viral vertical YouTube Shorts thumbnail, bold graphic composition, "
        f"dramatic rim lighting, high contrast, expressive face, clean negative space "
        f"for headline text, no watermark, no logos. Theme: {hook_line}"
    )


class ComfyUIProvider:
    """Minimal ComfyUI HTTP client. Works with the bundled FLUX schnell workflow."""

    def __init__(self) -> None:
        self.base = settings.comfyui_url.rstrip("/")
        self.workflow_path = Path(settings.comfyui_workflow)
        if not self.workflow_path.exists():
            raise FileNotFoundError(f"ComfyUI workflow not found: {self.workflow_path}")

    def generate(
        self,
        frames: list[Path],
        hook_line: str,
        score: int,
        clip_id: str,
        workdir: Path,
        count: int = 3,
        progress=None,
    ) -> list[ThumbnailArtifact]:
        import json

        artifacts: list[ThumbnailArtifact] = []
        with httpx.Client(timeout=settings.comfyui_timeout_seconds) as client:
            reference = self._upload(client, frames[0])
            for index in range(count):
                workflow = json.loads(self.workflow_path.read_text(encoding="utf-8"))
                self._tune(workflow, hook_line, reference, index)
                response = client.post(f"{self.base}/prompt", json={"prompt": workflow})
                response.raise_for_status()
                prompt_id = response.json()["prompt_id"]
                images = self._wait(client, prompt_id)
                if not images:
                    raise RuntimeError("ComfyUI returned no images")
                target = workdir / f"{clip_id}_thumb_{index + 1}.jpg"
                self._download(client, images[0], target)
                artifacts.append(
                    ThumbnailArtifact(
                        variant=index,
                        path=str(target),
                        prompt=_prompt(hook_line),
                        overlay_text=hook_line,
                        provider="comfyui",
                    )
                )
                if progress:
                    progress(0.2 + (index + 1) / count * 0.75, f"FLUX thumbnail {index + 1}/{count}")
        return artifacts

    def _upload(self, client: httpx.Client, path: Path) -> str:
        with path.open("rb") as handle:
            response = client.post(
                f"{self.base}/upload/image",
                files={"image": (path.name, handle, "image/jpeg")},
            )
        response.raise_for_status()
        return response.json().get("name", path.name)

    def _tune(self, workflow: dict, hook_line: str, image_name: str, variant: int) -> None:
        for node in workflow.values():
            class_type = node.get("class_type", "")
            inputs = node.setdefault("inputs", {})
            if class_type == "CLIPTextEncode" and "text" in inputs:
                inputs["text"] = (
                    f"{_prompt(hook_line)}. Variant {variant + 1}: "
                    f"{'close-up portrait' if variant == 1 else 'wide cinematic composition' if variant == 2 else 'bold centered subject'}."
                )
            if class_type == "LoadImage" and "image" in inputs:
                inputs["image"] = image_name
            if class_type in {"EmptyLatentImage", "EmptySD3LatentImage", "EmptyFluxLatentImage"}:
                inputs["width"] = settings.thumbnail_width
                inputs["height"] = settings.thumbnail_height
                inputs["batch_size"] = 1
            if class_type == "KSampler":
                inputs["seed"] = 42 + variant * 1337
            if class_type == "SaveImage":
                inputs["filename_prefix"] = f"clipforge_{variant + 1}"

    def _wait(self, client: httpx.Client, prompt_id: str) -> list[dict]:
        import time

        deadline = time.time() + settings.comfyui_timeout_seconds
        while time.time() < deadline:
            response = client.get(f"{self.base}/history/{prompt_id}")
            response.raise_for_status()
            data = response.json()
            if prompt_id in data:
                outputs = data[prompt_id].get("outputs", {})
                images: list[dict] = []
                for output in outputs.values():
                    images.extend(output.get("images", []))
                return images
            time.sleep(1.5)
        raise TimeoutError("ComfyUI image generation timed out")

    def _download(self, client: httpx.Client, image: dict, target: Path) -> None:
        response = client.get(
            f"{self.base}/view",
            params={
                "filename": image.get("filename"),
                "subfolder": image.get("subfolder", ""),
                "type": image.get("type", "output"),
            },
        )
        response.raise_for_status()
        target.write_bytes(response.content)
