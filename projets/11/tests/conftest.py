"""Shared fixtures: everything here runs on CPU, without any real weights."""

import os
import sys

import numpy as np
import pytest
import torch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from wanmini.memguard import MemGuard, Sample  # noqa: E402


class FakeRam:
    """Scripted RAM probe: returns the next value of a list, then the last."""

    def __init__(self, values_mb):
        self.values = list(values_mb)
        self.calls = 0

    def __call__(self):
        v = self.values[min(self.calls, len(self.values) - 1)]
        self.calls += 1
        return Sample(ram_available_mb=v, process_rss_mb=1000.0)


class SimVAE:
    """Stand-in for the Wan VAE with the same shapes (x8 space, x4 time)."""

    def encode(self, videos):
        out = []
        for v in videos:  # [3, T, H, W]
            first, rest = v[:, :1], v[:, 1:]
            t = torch.cat([first, rest.reshape(3, -1, 4, *v.shape[2:]).mean(2)], dim=1)
            z = torch.nn.functional.avg_pool2d(t.transpose(0, 1), 8).transpose(0, 1)
            out.append(torch.cat([z] * 6, dim=0)[:16])
        return out

    def decode(self, zs):
        out = []
        for z in zs:  # [16, t, h, w]
            rgb = torch.tanh(z[:3])
            rgb = torch.nn.functional.interpolate(rgb.transpose(0, 1), scale_factor=8).transpose(0, 1)
            out.append(torch.cat([rgb[:, :1], rgb[:, 1:].repeat_interleave(4, dim=1)], dim=1))
        return out


class SimClip:
    def visual(self, videos):
        return torch.zeros(1, 257, 1280)


class SimBackend:
    """Tiny random Wan networks (real reference classes) + fake VAE/CLIP/T5."""

    def __init__(self):
        self.loads = []
        self.encoded = []

    def text_encoder_path(self):
        return __file__

    def encode_prompts(self, prompts):
        self.encoded.append(list(prompts))
        out = []
        for p in prompts:
            g = torch.Generator().manual_seed(abs(hash(p)) % (2**31))
            out.append(torch.randn(7, 4096, generator=g) * 0.05)
        return out

    def dit(self, kind):
        from wanmini.vendor.wan21.modules.model import WanModel
        from wanmini.vendor.wan21.modules.vace_model import VaceWanModel

        self.loads.append(kind)
        torch.manual_seed(0)
        common = dict(dim=48, ffn_dim=96, freq_dim=32, num_heads=4, num_layers=2, text_len=512)
        if kind == "vace":
            net = VaceWanModel(vace_layers=[0], vace_in_dim=96, in_dim=16, **common)
            for p in net.vace_blocks.parameters():  # zero-initialised projections would hide the context
                torch.nn.init.normal_(p, std=0.05)
        else:
            net = WanModel(model_type="i2v" if kind == "inp" else "t2v", in_dim=36 if kind == "inp" else 16, **common)
        torch.nn.init.normal_(net.head.head.weight, std=0.05)
        return net.eval().requires_grad_(False)

    def vae(self):
        return SimVAE()

    def clip(self):
        return SimClip()


@pytest.fixture
def backend():
    return SimBackend()


@pytest.fixture
def quiet_guard():
    return MemGuard(floor_mb=1.0, hard_floor_mb=0, verbose=False)


@pytest.fixture
def small_cfg():
    from wanmini.pipeline import GenConfig

    return GenConfig(width=64, height=48, frames=17, steps=2, seed=3, negative="bad")


def gradient_frames(n, h=48, w=64, shift=0):
    y, x = np.mgrid[0:h, 0:w]
    base = np.stack([(x * 3 + shift) % 256, (y * 5) % 256, ((x + y) * 2) % 256], -1).astype(np.uint8)
    return np.stack([np.roll(base, i, axis=1) for i in range(n)])
