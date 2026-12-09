"""Smart reframe: face-following vertical crop with smoothed keyframes.

Default is `center` so the MVP runs with zero extra dependencies. Setting
REFRAME_MODE=face uses OpenCV's bundled Haar cascade (no model download) and
gracefully falls back to center if OpenCV is unavailable or no faces are found.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from ..config import settings
from ..logging import get_logger
from ..schemas import MediaInfo

log = get_logger(__name__)


@dataclass
class CropPlan:
    filter_prefix: str
    x_keyframes: list[tuple[float, float]] = field(default_factory=list)
    dynamic: bool = False
    mode: str = "center"


def plan_crop(media: MediaInfo, start: float, end: float) -> CropPlan:
    width, height = max(1, media.width), max(1, media.height)
    target_ratio = settings.render_width / settings.render_height
    source_ratio = width / height

    if source_ratio >= target_ratio:
        scaled_width = _even(round(width * settings.render_height / height))
        centers: list[tuple[float, float]] = [(0.0, 0.5)]
        mode = "center"
        if settings.reframe_mode == "face" and (end - start) > 0.5:
            detected = track_face_centers(media.path, start, end)
            if detected:
                centers = smooth_centers(detected, settings.reframe_smoothing)
                mode = "face"
        max_x = max(0, scaled_width - settings.render_width)
        if centers and (len(centers) > 1 or abs(centers[0][1] - 0.5) > 0.02):
            x_expr = build_x_expression(centers, scaled_width, max_x, end - start)
            prefix = (
                f"scale=-2:{settings.render_height},"
                f"crop={settings.render_width}:{settings.render_height}:x='{x_expr}':y=0"
            )
            return CropPlan(
                filter_prefix=prefix,
                x_keyframes=centers,
                dynamic=len(centers) > 1,
                mode=mode,
            )
        prefix = (
            f"scale=-2:{settings.render_height},"
            f"crop={settings.render_width}:{settings.render_height}:(iw-{settings.render_width})/2:0"
        )
        return CropPlan(filter_prefix=prefix, x_keyframes=centers, dynamic=False, mode=mode)

    # Portrait / square source narrower than 9:16: scale by width, crop vertically.
    prefix = (
        f"scale={settings.render_width}:-2,"
        f"crop={settings.render_width}:{settings.render_height}:0:(ih-{settings.render_height})/2"
    )
    return CropPlan(filter_prefix=prefix, mode="center-vertical")


def build_x_expression(
    centers: list[tuple[float, float]],
    scaled_width: int,
    max_x: int,
    duration: float,
) -> str:
    """Piecewise-linear crop x expression in scaled pixel coordinates."""
    if max_x <= 0:
        return "0"
    keys: list[tuple[float, float]] = []
    for t, center in centers:
        x = _clamp(center * scaled_width - settings.render_width / 2, 0, max_x)
        keys.append((max(0.0, min(duration, t)), round(x, 1)))
    keys.sort()
    # Quantize + drop redundant points so the FFmpeg expression stays small.
    compact: list[tuple[float, float]] = []
    for t, x in keys:
        if compact and abs(compact[-1][1] - x) < 3:
            continue
        compact.append((t, x))
    if not compact:
        return f"{max_x / 2:.1f}"
    if len(compact) == 1:
        return f"{compact[0][1]:.1f}"

    expr = f"{compact[-1][1]:.1f}"
    for index in range(len(compact) - 2, -1, -1):
        t0, x0 = compact[index]
        t1, x1 = compact[index + 1]
        span = max(0.001, t1 - t0)
        # Clamp removes overshoot from linear interpolation between sparse samples.
        segment = (
            f"max(0,min({max_x},({x0:.1f}+({x1 - x0:.1f})*(t-{t0:.2f})/{span:.2f})))"
        )
        expr = f"if(lt(t,{t1:.2f}),{segment},{expr})"
    return expr


def track_face_centers(path: str, start: float, end: float) -> list[tuple[float, float]]:
    try:
        import cv2  # type: ignore
    except ImportError:
        log.warning("OpenCV not installed; REFRAME_MODE=face falls back to center")
        return []

    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    cascade = cv2.CascadeClassifier(cascade_path)
    if cascade.empty():
        return []

    capture = cv2.VideoCapture(path)
    if not capture.isOpened():
        return []

    source_fps = capture.get(cv2.CAP_PROP_FPS) or 30.0
    step = max(1, int(round(source_fps * max(0.2, settings.reframe_sample_interval))))
    start_frame = int(start * source_fps)
    end_frame = int(end * source_fps)
    capture.set(cv2.CAP_PROP_POS_FRAMES, start_frame)

    centers: list[tuple[float, float]] = []
    frame_index = start_frame
    misses = 0
    try:
        while frame_index < end_frame:
            ok, frame = capture.read()
            if not ok:
                break
            if (frame_index - start_frame) % step == 0:
                height, width = frame.shape[:2]
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                faces = cascade.detectMultiScale(gray, scaleFactor=1.12, minNeighbors=5, minSize=(48, 48))
                if len(faces):
                    # Largest face = active speaker in most podcast/interview shots.
                    x, _, w, _ = max(faces, key=lambda rect: rect[2] * rect[3])
                    centers.append(((frame_index - start_frame) / source_fps, (x + w / 2) / width))
                    misses = 0
                else:
                    misses += 1
            frame_index += 1
    finally:
        capture.release()

    if misses > len(centers) * 2 or not centers:
        return []
    return centers


def smooth_centers(
    centers: list[tuple[float, float]], alpha: float = 0.75
) -> list[tuple[float, float]]:
    if not centers:
        return centers
    alpha = _clamp(alpha, 0.0, 0.98)
    smoothed: list[tuple[float, float]] = []
    previous = centers[0][1]
    for t, value in centers:
        previous = alpha * previous + (1 - alpha) * value
        smoothed.append((t, previous))
    # Preserve the last observed value across the remainder of the clip.
    smoothed.append((smoothed[-1][0] + 1.0, smoothed[-1][1]))
    return smoothed


def _even(value: int) -> int:
    return value if value % 2 == 0 else value + 1


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))
