"""Video helpers: ffmpeg I/O, colour matching between segments, assembly.

Frames are numpy uint8 arrays [T, H, W, 3] (RGB) everywhere.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess

import numpy as np

FPS = 16


# ------------------------------------------------------------------ ffmpeg
def ffmpeg_exe() -> str:
    """ffmpeg from WANMINI_FFMPEG, the PATH, or the imageio-ffmpeg package."""
    exe = os.environ.get("WANMINI_FFMPEG") or shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as e:
        raise RuntimeError("ffmpeg not found: install it or `pip install imageio-ffmpeg`") from e


def _run(args: list, stdin: bytes | None = None) -> subprocess.CompletedProcess:
    proc = subprocess.run(args, input=stdin, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if proc.returncode != 0:
        raise RuntimeError("ffmpeg failed:\n" + proc.stderr.decode("utf-8", "replace")[-1500:])
    return proc


def write_video(frames: np.ndarray, path: str, fps: int = FPS, crf: int = 16) -> None:
    t, h, w, _ = frames.shape
    if h % 2 or w % 2:
        raise ValueError("frame size must be even")
    _run(
        [ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
         "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-an", "-c:v", "libx264", "-preset", "medium",
         "-crf", str(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", path],
        stdin=np.ascontiguousarray(frames, dtype=np.uint8).tobytes(),
    )


def video_size(path: str) -> tuple:
    proc = subprocess.run([ffmpeg_exe(), "-hide_banner", "-i", path], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    m = re.search(r"Video:.*?\b(\d{2,5})x(\d{2,5})\b", proc.stderr.decode("utf-8", "replace"))
    if not m:
        raise RuntimeError(f"cannot read the size of {path}")
    return int(m.group(1)), int(m.group(2))


def read_video(path: str) -> np.ndarray:
    w, h = video_size(path)
    raw = _run([ffmpeg_exe(), "-loglevel", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout
    n = len(raw) // (w * h * 3)
    return np.frombuffer(raw[: n * w * h * 3], dtype=np.uint8).reshape(n, h, w, 3)


def load_image(path: str, width: int, height: int) -> np.ndarray:
    """Read an image, resize to cover the target and crop the centre."""
    from PIL import Image

    img = Image.open(path).convert("RGB")
    scale = max(width / img.width, height / img.height)
    nw, nh = max(width, round(img.width * scale)), max(height, round(img.height * scale))
    img = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left, top = (nw - width) // 2, (nh - height) // 2
    return np.asarray(img.crop((left, top, left + width, top + height)), dtype=np.uint8)


def fit_frames(frames: np.ndarray, width: int, height: int) -> np.ndarray:
    """Resize frames [T, H, W, 3] to the target size (cover + centre crop)."""
    if frames.shape[1:3] == (height, width):
        return frames
    from PIL import Image

    out = np.empty((len(frames), height, width, 3), dtype=np.uint8)
    for i, f in enumerate(frames):
        img = Image.fromarray(f)
        scale = max(width / img.width, height / img.height)
        nw, nh = max(width, round(img.width * scale)), max(height, round(img.height * scale))
        img = img.resize((nw, nh), Image.Resampling.LANCZOS)
        left, top = (nw - width) // 2, (nh - height) // 2
        out[i] = np.asarray(img.crop((left, top, left + width, top + height)))
    return out


# ------------------------------------------------------------------ colour
_M_RGB2XYZ = np.array(
    [[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]],
    dtype=np.float32,
)
_M_XYZ2RGB = np.linalg.inv(_M_RGB2XYZ).astype(np.float32)
_WHITE = np.array([0.95047, 1.0, 1.08883], dtype=np.float32)  # D65


def rgb_to_lab(rgb_u8: np.ndarray) -> np.ndarray:
    c = rgb_u8.astype(np.float32) / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    xyz = lin @ _M_RGB2XYZ.T / _WHITE
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16.0 / 116.0)
    return np.stack([116.0 * f[..., 1] - 16.0, 500.0 * (f[..., 0] - f[..., 1]), 200.0 * (f[..., 1] - f[..., 2])], axis=-1)


def lab_to_rgb(lab: np.ndarray) -> np.ndarray:
    fy = (lab[..., 0] + 16.0) / 116.0
    f = np.stack([fy + lab[..., 1] / 500.0, fy, fy - lab[..., 2] / 200.0], axis=-1)
    xyz = np.where(f > 0.206893, f**3, (f - 16.0 / 116.0) / 7.787) * _WHITE
    lin = np.clip(xyz @ _M_XYZ2RGB.T, 0.0, 1.0)
    c = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    return np.clip(np.round(c * 255.0), 0, 255).astype(np.uint8)


def lab_stats(frames: np.ndarray) -> tuple:
    lab = rgb_to_lab(frames).reshape(-1, 3)
    return lab.mean(axis=0), lab.std(axis=0)


def color_transfer_params(new_head: np.ndarray, prev_tail: np.ndarray, gain_limits=(0.8, 1.25)) -> tuple:
    """Lab gain/offset that brings ``new_head`` back to ``prev_tail``.

    Both arrays show the same instants (the overlap), so any difference in
    their statistics is colour drift, not content.
    """
    mean_new, std_new = lab_stats(new_head)
    mean_ref, std_ref = lab_stats(prev_tail)
    gain = np.clip(std_ref / np.maximum(std_new, 1e-3), *gain_limits)
    return mean_new, gain, mean_ref


def apply_color_transfer(frames: np.ndarray, params: tuple, strength: float = 1.0) -> np.ndarray:
    """Apply the correction to every frame of a segment (frame by frame)."""
    if strength <= 0:
        return frames
    mean_new, gain, mean_ref = params
    out = np.empty_like(frames)
    for i, f in enumerate(frames):
        lab = rgb_to_lab(f)
        fixed = lab_to_rgb((lab - mean_new) * gain + mean_ref).astype(np.float32)
        out[i] = np.clip(np.round((1 - strength) * f + strength * fixed), 0, 255).astype(np.uint8)
    return out


# ---------------------------------------------------------------- assembly
def total_frames(counts: list, fade: int) -> int:
    return sum(counts) - fade * (len(counts) - 1)


def assembly_command(paths: list, counts: list, fade: int, out: str, fps: int = FPS, crf: int = 16) -> list:
    """ffmpeg command joining the segments, with an ``xfade`` cross-fade of
    ``fade`` frames between neighbours (plain concatenation when fade = 0)."""
    if len(paths) != len(counts) or not paths:
        raise ValueError("one frame count per segment is required")
    if fade < 0 or any(fade >= c for c in counts):
        raise ValueError("fade must be shorter than every segment")
    cmd = [ffmpeg_exe(), "-y", "-loglevel", "error"]
    for p in paths:
        cmd += ["-i", p]
    parts = [f"[{i}:v]settb=AVTB,fps={fps},format=yuv420p,setpts=PTS-STARTPTS[v{i}]" for i in range(len(paths))]
    last = "v0"
    if len(paths) > 1:
        if fade == 0:
            parts.append("".join(f"[v{i}]" for i in range(len(paths))) + f"concat=n={len(paths)}:v=1:a=0[out]")
        else:
            length = counts[0]
            for i in range(1, len(paths)):
                tag = "out" if i == len(paths) - 1 else f"x{i}"
                offset = (length - fade) / fps
                parts.append(f"[{last}][v{i}]xfade=transition=fade:duration={fade / fps:.6f}:offset={offset:.6f}[{tag}]")
                last = tag
                length += counts[i] - fade
        last = "out"
    cmd += ["-filter_complex", ";".join(parts), "-map", f"[{last}]", "-an", "-c:v", "libx264", "-preset", "medium",
            "-crf", str(crf), "-pix_fmt", "yuv420p", "-r", str(fps), "-movflags", "+faststart", out]
    return cmd


def assemble(paths: list, counts: list, fade: int, out: str, fps: int = FPS) -> int:
    _run(assembly_command(paths, counts, fade, out, fps))
    return total_frames(counts, fade)
