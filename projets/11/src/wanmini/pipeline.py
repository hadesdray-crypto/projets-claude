"""Generation pipeline: text-to-video, Fun InP (start image) and VACE.

The sampling loop and the conditioning (image mask for InP, frames/masks for
VACE) follow the Apache-2.0 Wan 2.1 reference scripts ``wan/text2video.py``,
``wan/image2video.py`` and ``wan/vace.py``. What is specific to this project
is the memory policy:

* one big model in memory at a time: text encoder -> (freed) -> CLIP image
  tower -> VAE -> transformer;
* weights streamed from disk to the device (see :mod:`wanmini.models`);
* a memory safe point at every step (see :mod:`wanmini.memguard`).
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import numpy as np
import torch
import torch.nn.functional as F

from . import models
from .textcache import EmbedCache

# Default negative prompt of Wan 2.1 (wan/configs/shared_config.py, Apache 2.0).
DEFAULT_NEGATIVE = (
    "色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，"
    "JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，"
    "手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走"
)
DEFAULT_SHIFT = {"t2v": 5.0, "vace": 5.0, "inp": 7.0}  # same defaults as Wan2GP
VAE_STRIDE = (4, 8, 8)
PATCH = (1, 2, 2)
FPS = 16


@dataclass
class GenConfig:
    width: int = 640
    height: int = 352
    frames: int = 81
    steps: int = 30
    guide: float = 5.0
    shift: float | None = None  # None -> DEFAULT_SHIFT of the mode
    seed: int = 0
    negative: str = DEFAULT_NEGATIVE

    def validate(self) -> None:
        if self.width % 16 or self.height % 16:
            raise ValueError("width and height must be multiples of 16")
        if self.frames < 5 or (self.frames - 1) % 4:
            raise ValueError("frames must be 4n+1 (5, 9, ..., 81)")
        if self.steps < 1:
            raise ValueError("steps must be at least 1")

    @property
    def latent_shape(self) -> tuple:
        return (16, (self.frames - 1) // 4 + 1, self.height // 8, self.width // 8)


def frames_to_tensor(frames: np.ndarray, device) -> torch.Tensor:
    """uint8 [T, H, W, 3] -> float [3, T, H, W] in [-1, 1]."""
    t = torch.from_numpy(np.array(frames, dtype=np.uint8)).to(device)  # copy: the source may be read-only
    return t.permute(3, 0, 1, 2).float().div_(127.5).sub_(1.0)


def tensor_to_frames(video: torch.Tensor) -> np.ndarray:
    """float [3, T, H, W] in [-1, 1] -> uint8 [T, H, W, 3]."""
    v = video.clamp(-1, 1).add(1.0).mul(127.5).round().to(torch.uint8)
    return v.permute(1, 2, 3, 0).cpu().numpy()


# ------------------------------------------------------- VACE conditioning
def vace_encode_frames(vae, frames: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
    """[3,T,H,W] + mask [1,T,H,W] (1 = generate) -> 32-channel latent."""
    m = torch.where(mask > 0.5, 1.0, 0.0)
    inactive = vae.encode([frames * (1 - m)])[0]
    reactive = vae.encode([frames * m])[0]
    return torch.cat((inactive, reactive), dim=0)


def vace_encode_mask(mask: torch.Tensor) -> torch.Tensor:
    """Mask [1,T,H,W] -> [64, latent T, H/8, W/8] (8x8 pixel-unshuffle)."""
    _, depth, height, width = mask.shape
    new_depth = int((depth + 3) // VAE_STRIDE[0])
    h, w = height // 8, width // 8
    m = mask[0].view(depth, h, 8, w, 8).permute(2, 4, 0, 1, 3).reshape(64, depth, h, w)
    return F.interpolate(m.unsqueeze(0), size=(new_depth, h, w), mode="nearest-exact").squeeze(0)


def inp_mask(frames: int, lat_h: int, lat_w: int, device) -> torch.Tensor:
    """4-channel InP mask: 1 on the known first frame, 0 elsewhere."""
    msk = torch.ones(1, frames, lat_h, lat_w, device=device)
    msk[:, 1:] = 0
    msk = torch.concat([torch.repeat_interleave(msk[:, 0:1], repeats=4, dim=1), msk[:, 1:]], dim=1)
    msk = msk.view(1, msk.shape[1] // 4, 4, lat_h, lat_w)
    return msk.transpose(1, 2)[0]


def say(message: str) -> None:
    """Progress line, flushed so that it shows at once in a redirected log."""
    print(message, flush=True)


# ---------------------------------------------------------------- backend
class RealBackend:
    """Loads the real networks from the Wan2GP weight files."""

    def __init__(self, weights, device, guard):
        self.weights, self.device, self.guard = weights, torch.device(device), guard

    def text_encoder_path(self) -> str:
        return self.weights.path("t5")

    def encode_prompts(self, prompts: list) -> list:
        with self.guard.phase("text encoder: load"):
            model, _ = models.build_t5(self.weights.path("t5"), self.device, self.guard)
            tokenizer = models.load_tokenizer(self.weights.tokenizer_dir())
        try:
            with self.guard.phase("text encoder: encode"):
                return models.encode_texts(model, tokenizer, prompts, self.device, self.guard)
        finally:
            del model
            models.release()

    def dit(self, kind: str):
        with self.guard.phase(f"transformer ({kind}): load"):
            if kind == "vace":
                return models.build_dit(self.weights.path("t2v"), self.device, self.guard,
                                        vace_module_path=self.weights.path("vace_module"))
            return models.build_dit(self.weights.path(kind), self.device, self.guard)

    def vae(self):
        with self.guard.phase("VAE: load"):
            return models.build_vae(self.weights.path("vae"), self.device, self.guard)

    def clip(self):
        with self.guard.phase("CLIP image encoder: load"):
            return models.build_clip_visual(self.weights.path("clip"), self.device, self.guard)


# --------------------------------------------------------------- pipeline
class Pipeline:
    def __init__(self, backend, device, guard, cache_dir: str | None = None, log=say):
        self.backend, self.device, self.guard, self.log = backend, torch.device(device), guard, log
        self.cache_dir = cache_dir
        self._dit = None
        self._dit_kind = None
        self._vae = None
        self._clip = None
        self._ctx: dict[str, torch.Tensor] = {}

    # ----------------------------------------------------------- text
    def prepare_prompts(self, prompts: list) -> dict:
        """Make the embeddings of ``prompts`` available (cache, else encode).

        The transformer is released first: the text encoder is never in
        memory at the same time as another big model.
        """
        prompts = list(dict.fromkeys(prompts))
        cache = EmbedCache(self.cache_dir, EmbedCache.encoder_identity(self.backend.text_encoder_path()))
        missing = []
        for p in prompts:
            if p in self._ctx:
                continue
            hit = cache.get(p)
            if hit is not None:
                self._ctx[p] = hit
            else:
                missing.append(p)
        self.log(f"[text] {len(prompts) - len(missing)} prompt(s) from cache, {len(missing)} to encode")
        if missing:
            self.unload_models()
            for p, ctx in zip(missing, self.backend.encode_prompts(missing)):
                self._ctx[p] = ctx
                cache.put(p, ctx)
        return {p: self._ctx[p] for p in prompts}

    def _contexts(self, prompt: str, negative: str) -> tuple:
        """Embeddings of both prompts; the text encoder is loaded at most once."""
        if prompt not in self._ctx or negative not in self._ctx:
            self.prepare_prompts([prompt, negative])
        return tuple(self._ctx[p].to(self.device).float() for p in (prompt, negative))

    # --------------------------------------------------------- models
    def unload_models(self) -> None:
        self._dit = self._dit_kind = self._vae = self._clip = None
        models.release()

    def _need_dit(self, kind: str):
        if self._dit_kind != kind:
            self._dit = self._dit_kind = None
            models.release()
            self._dit = self.backend.dit(kind)
            self._dit_kind = kind
        return self._dit

    def _need_vae(self):
        if self._vae is None:
            self._vae = self.backend.vae()
        return self._vae

    def _need_clip(self):
        if self._clip is None:
            self._clip = self.backend.clip()
        return self._clip

    # ------------------------------------------------------- sampling
    def _denoise(self, model, cfg: GenConfig, shift: float, cond: dict, null: dict) -> torch.Tensor:
        from .vendor.wan21.utils.fm_solvers_unipc import FlowUniPCMultistepScheduler

        shape = cfg.latent_shape
        seq_len = math.ceil(shape[2] * shape[3] / (PATCH[1] * PATCH[2]) * shape[1])
        gen = torch.Generator("cpu").manual_seed(int(cfg.seed))
        latent = torch.randn(shape, generator=gen, dtype=torch.float32).to(self.device)
        scheduler = FlowUniPCMultistepScheduler(num_train_timesteps=1000, shift=1, use_dynamic_shifting=False)
        scheduler.set_timesteps(cfg.steps, device=self.device, shift=shift)
        timesteps = scheduler.timesteps
        on_gpu = self.device.type == "cuda"
        t0 = time.time()
        with self.guard.phase("denoising"), torch.no_grad(), torch.autocast(
            self.device.type, dtype=torch.bfloat16, enabled=on_gpu
        ):
            for i, t in enumerate(timesteps):
                self.guard.check(f"denoising step {i + 1}/{len(timesteps)}")
                ts = torch.stack([t]).to(self.device)
                pred = model([latent], t=ts, seq_len=seq_len, **cond)[0]
                if cfg.guide != 1.0:
                    uncond = model([latent], t=ts, seq_len=seq_len, **null)[0]
                    pred = uncond + cfg.guide * (pred - uncond)
                latent = scheduler.step(pred.unsqueeze(0), t, latent.unsqueeze(0), return_dict=False)[0].squeeze(0)
                self.log(f"[denoise] step {i + 1}/{len(timesteps)} ({time.time() - t0:.0f} s)")
        return latent

    def _decode(self, latent: torch.Tensor) -> np.ndarray:
        self.guard.check("VAE decoding")
        with self.guard.phase("VAE: decode"), torch.no_grad():
            video = self._need_vae().decode([latent])[0]
        return tensor_to_frames(video)

    # ---------------------------------------------------------- modes
    def t2v(self, prompt: str, cfg: GenConfig) -> np.ndarray:
        cfg.validate()
        ctx, neg = self._contexts(prompt, cfg.negative)
        model = self._need_dit("t2v")
        shift = cfg.shift if cfg.shift is not None else DEFAULT_SHIFT["t2v"]
        latent = self._denoise(model, cfg, shift, {"context": [ctx]}, {"context": [neg]})
        return self._decode(latent)

    def inp(self, prompt: str, image: np.ndarray, cfg: GenConfig) -> np.ndarray:
        """Fun InP: ``image`` (uint8 [H, W, 3], already at the target size) is frame 0."""
        cfg.validate()
        if image.shape[:2] != (cfg.height, cfg.width):
            raise ValueError("start image must already have the target size")
        ctx, neg = self._contexts(prompt, cfg.negative)
        img = frames_to_tensor(image[None], self.device)[:, 0]  # [3, H, W]
        with torch.no_grad():
            self.guard.check("CLIP image encoding")
            with self.guard.phase("CLIP image encoder: run"):
                clip_fea = self._need_clip().visual([img[:, None, :, :]]).float()
            self._clip = None  # 2.5 GB given back before the transformer runs
            models.release()
            self.guard.check("VAE encoding")
            with self.guard.phase("VAE: encode"):
                pixels = torch.concat(
                    [img[:, None], torch.zeros(3, cfg.frames - 1, cfg.height, cfg.width, device=self.device)], dim=1
                )
                y = self._need_vae().encode([pixels])[0]
        y = torch.concat([inp_mask(cfg.frames, cfg.height // 8, cfg.width // 8, self.device), y])
        model = self._need_dit("inp")
        shift = cfg.shift if cfg.shift is not None else DEFAULT_SHIFT["inp"]
        common = {"clip_fea": clip_fea, "y": [y]}
        latent = self._denoise(model, cfg, shift, {"context": [ctx], **common}, {"context": [neg], **common})
        return self._decode(latent)

    def vace(self, prompt: str, known: np.ndarray | None, cfg: GenConfig, context_scale: float = 1.0) -> np.ndarray:
        """VACE: the first ``len(known)`` frames are given, the rest is generated.

        ``known`` is uint8 [K, H, W, 3] with K = 1 or 4n+1, or None (pure
        text-to-video through VACE).
        """
        cfg.validate()
        ctx, neg = self._contexts(prompt, cfg.negative)
        video = torch.zeros(3, cfg.frames, cfg.height, cfg.width, device=self.device)
        mask = torch.ones(1, cfg.frames, cfg.height, cfg.width, device=self.device)
        if known is not None and len(known):
            k = len(known)
            if k >= cfg.frames or (k - 1) % 4:
                raise ValueError("number of known frames must be 4n+1 and smaller than the segment")
            if known.shape[1:3] != (cfg.height, cfg.width):
                raise ValueError("known frames must already have the target size")
            video[:, :k] = frames_to_tensor(known, self.device)
            mask[:, :k] = 0
        with torch.no_grad():
            self.guard.check("VAE encoding")
            with self.guard.phase("VAE: encode"):
                z = torch.cat([vace_encode_frames(self._need_vae(), video, mask), vace_encode_mask(mask)], dim=0)
        del video, mask
        model = self._need_dit("vace")
        shift = cfg.shift if cfg.shift is not None else DEFAULT_SHIFT["vace"]
        common = {"vace_context": [z], "vace_context_scale": context_scale}
        latent = self._denoise(model, cfg, shift, {"context": [ctx], **common}, {"context": [neg], **common})
        return self._decode(latent)
