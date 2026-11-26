"""Long videos: chain segments with continuity, colour matching and a fade.

Scenario file: one prompt per line = one segment. Empty lines and lines
starting with ``#`` are ignored.

Two ways to continue from one segment to the next:

* ``inp``  (Fun InP 1.3B): the last image of a segment is the start image of
  the next one (overlap = 1 image). Without ``--image`` the first segment is
  made by the text-to-video model.
* ``vace`` (VACE 1.3B): the last ``overlap`` images (4n+1, default 9) are given
  again to the next segment, which regenerates them and continues. The
  cross-fade blends the two versions of these shared images.

Every finished segment is written to disk with its last images (lossless), so
a run stopped by the memory guard is resumed by running the same command.
"""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import asdict, dataclass, replace

import numpy as np

from . import video
from .memguard import MemoryGuardStop
from .pipeline import GenConfig, say

STATE_FILE = "chain_state.json"


@dataclass
class ChainConfig:
    mode: str = "vace"  # "inp" or "vace"
    overlap: int = 9  # frames shared by neighbours (forced to 1 in "inp" mode)
    fade: int | None = None  # frames cross-faded; None -> overlap ("vace") or 0 ("inp")
    color_strength: float = 1.0  # 0 disables the colour correction

    def resolved(self) -> "ChainConfig":
        if self.mode not in ("inp", "vace"):
            raise ValueError("mode must be 'inp' or 'vace'")
        overlap = 1 if self.mode == "inp" else self.overlap
        if (overlap - 1) % 4:
            raise ValueError("overlap must be 4n+1 (1, 5, 9, 13, 17...)")
        fade = (0 if self.mode == "inp" else overlap) if self.fade is None else self.fade
        if not 0 <= fade <= overlap:
            raise ValueError("fade must be between 0 and the overlap")
        return replace(self, overlap=overlap, fade=fade)


def read_scenario(path: str) -> list:
    with open(path, encoding="utf-8") as f:
        lines = [ln.strip() for ln in f]
    prompts = [ln for ln in lines if ln and not ln.startswith("#")]
    if not prompts:
        raise ValueError(f"{path}: no prompt found (one line per segment)")
    return prompts


def planned_frames(n_segments: int, frames: int, overlap: int) -> int:
    return frames + (n_segments - 1) * (frames - overlap)


def _signature(prompts, gen: GenConfig, chain: ChainConfig, image) -> str:
    payload = {
        "prompts": prompts,
        "gen": asdict(gen),
        "chain": asdict(chain),
        "image": hashlib.sha256(np.ascontiguousarray(image).tobytes()).hexdigest() if image is not None else None,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def _paths(out_dir: str, k: int) -> tuple:
    stem = os.path.join(out_dir, f"segment_{k + 1:03d}")
    return stem + ".mp4", stem + ".tail.npz"


def run_chain(pipe, prompts: list, gen: GenConfig, chain: ChainConfig, out_dir: str, out_path: str,
              image: np.ndarray | None = None, log=say) -> dict:
    """Generate every segment, then assemble. Returns a summary dict.

    ``summary["stopped"]`` holds the reason when the memory guard ended the
    run early (finished segments stay on disk; run again to resume).
    """
    chain = chain.resolved()
    gen.validate()
    if chain.overlap >= gen.frames:
        raise ValueError("overlap must be smaller than the segment length")
    os.makedirs(out_dir, exist_ok=True)
    n = len(prompts)
    total = planned_frames(n, gen.frames, chain.overlap)
    log(f"[chain] {n} segment(s) of {gen.frames} frames, overlap {chain.overlap}, fade {chain.fade} "
        f"-> {total} frames = {total / video.FPS:.1f} s at {video.FPS} fps")

    signature = _signature(prompts, gen, chain, image)
    state_path = os.path.join(out_dir, STATE_FILE)
    state = {"signature": signature, "segments": {}}
    if os.path.isfile(state_path):
        try:
            with open(state_path, encoding="utf-8") as f:
                old = json.load(f)
            if old.get("signature") == signature:
                state = old
            else:
                log("[chain] settings changed since the last run in this folder: starting again from segment 1")
        except (OSError, ValueError):
            pass

    def save_state():
        with open(state_path, "w", encoding="utf-8") as f:
            json.dump(state, f, indent=2)

    summary = {"segments_planned": n, "segments_done": 0, "frames": 0, "stopped": None, "output": None}
    tail = None
    try:
        # every prompt is encoded now, in one pass, before any video model loads
        pipe.prepare_prompts(prompts + [gen.negative])
        for k, prompt in enumerate(prompts):
            mp4, tail_file = _paths(out_dir, k)
            done = state["segments"].get(str(k))
            if done and os.path.isfile(mp4) and os.path.isfile(tail_file):
                tail = np.load(tail_file)["frames"]
                log(f"[chain] segment {k + 1}/{n}: already done, kept")
                summary["segments_done"] += 1
                continue
            for later in [key for key in state["segments"] if int(key) >= k]:
                del state["segments"][later]  # everything after a redone segment is stale
            log(f"[chain] segment {k + 1}/{n}: {prompt[:70]}")
            cfg = replace(gen, seed=gen.seed + k)
            if chain.mode == "inp":
                start = image if k == 0 else tail[-1]
                frames = pipe.t2v(prompt, cfg) if start is None else pipe.inp(prompt, start, cfg)
            else:
                known = (image[None] if image is not None else None) if k == 0 else tail
                frames = pipe.vace(prompt, known, cfg)
            if k > 0 and chain.color_strength > 0:
                params = video.color_transfer_params(frames[: chain.overlap], tail[-chain.overlap:])
                frames = video.apply_color_transfer(frames, params, chain.color_strength)
            kept = frames if k == 0 else frames[chain.overlap - chain.fade:]
            video.write_video(kept, mp4)
            tail = frames[-chain.overlap:].copy()
            np.savez_compressed(tail_file, frames=tail)
            state["segments"][str(k)] = {"frames": int(len(kept)), "seed": cfg.seed}
            save_state()
            summary["segments_done"] += 1
            del frames, kept
    except MemoryGuardStop as stop:
        summary["stopped"] = str(stop)
        log(f"[chain] STOPPED by the memory guard: {stop}")
        log("[chain] finished segments are kept; run the same command again to resume")
    finally:
        pipe.unload_models()
        save_state()

    if summary["stopped"] is None:
        files = [_paths(out_dir, k)[0] for k in range(n)]
        counts = [state["segments"][str(k)]["frames"] for k in range(n)]
        summary["frames"] = video.assemble(files, counts, chain.fade, out_path)
        summary["output"] = out_path
        log(f"[chain] done: {out_path} ({summary['frames']} frames, {summary['frames'] / video.FPS:.1f} s)")
    return summary
