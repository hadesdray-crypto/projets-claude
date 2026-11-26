"""Pipeline simulated on CPU: real Wan network classes at toy size with random
weights, fake VAE / CLIP / text encoder. Checks the plumbing, not the images."""

import numpy as np
import pytest
import torch
from conftest import FakeRam, gradient_frames

from wanmini import pipeline as pl
from wanmini.memguard import MemGuard, MemoryGuardStop
from wanmini.pipeline import GenConfig, Pipeline


def make(backend, guard, tmp_path=None):
    return Pipeline(backend, "cpu", guard, cache_dir=str(tmp_path / "cache") if tmp_path else None, log=lambda *_: None)


def test_t2v_shape_range_and_seed(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    a = pipe.t2v("a cat", small_cfg)
    assert a.shape == (17, 48, 64, 3) and a.dtype == np.uint8 and a.std() > 0
    assert np.array_equal(a, pipe.t2v("a cat", small_cfg))
    other = pipe.t2v("a cat", GenConfig(**{**small_cfg.__dict__, "seed": 4}))
    assert not np.array_equal(a, other)


def test_prompt_and_negative_are_encoded_in_one_pass(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    pipe.t2v("a cat", small_cfg)
    assert backend.encoded == [["a cat", "bad"]]


def test_disk_cache_avoids_the_text_encoder(backend, quiet_guard, small_cfg, tmp_path):
    make(backend, quiet_guard, tmp_path).t2v("a cat", small_cfg)
    assert len(backend.encoded) == 1
    second = make(backend, quiet_guard, tmp_path)  # new process, same cache folder
    second.t2v("a cat", small_cfg)
    assert len(backend.encoded) == 1
    second.t2v("a dog", small_cfg)
    assert backend.encoded[-1] == ["a dog"]


def test_cached_embeddings_are_identical(backend, quiet_guard, small_cfg, tmp_path):
    a = make(backend, quiet_guard, tmp_path).t2v("a cat", small_cfg)
    b = make(backend, quiet_guard, tmp_path).t2v("a cat", small_cfg)
    assert np.array_equal(a, b)


def test_transformer_is_released_before_the_text_encoder_runs(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    pipe.t2v("a cat", small_cfg)
    assert pipe._dit is not None
    seen = []
    original = backend.encode_prompts
    backend.encode_prompts = lambda prompts: (seen.append(pipe._dit), original(prompts))[1]
    pipe.t2v("new prompt", small_cfg)
    assert seen == [None]


def test_inp_uses_the_image_model_and_the_start_image(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    img = gradient_frames(1)[0]
    out = pipe.inp("a cat", img, small_cfg)
    assert out.shape == (17, 48, 64, 3) and backend.loads == ["inp"]
    assert pipe._clip is None  # CLIP is given back before the transformer runs
    other = pipe.inp("a cat", 255 - img, small_cfg)
    assert not np.array_equal(out, other)
    with pytest.raises(ValueError):
        pipe.inp("a cat", img[:40], small_cfg)


def test_inp_mask_matches_the_reference_layout():
    m = pl.inp_mask(17, 6, 8, "cpu")
    assert m.shape == (4, 5, 6, 8)
    assert bool((m[:, 0] == 1).all()) and bool((m[:, 1:] == 0).all())


def test_vace_shapes_and_known_frames_change_the_result(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    free = pipe.vace("a cat", None, small_cfg)
    guided = pipe.vace("a cat", gradient_frames(5), small_cfg)
    assert free.shape == guided.shape == (17, 48, 64, 3) and backend.loads == ["vace"]
    assert not np.array_equal(free, guided)


def test_vace_rejects_bad_known_frames(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    with pytest.raises(ValueError):
        pipe.vace("a cat", gradient_frames(4), small_cfg)  # not 4n+1
    with pytest.raises(ValueError):
        pipe.vace("a cat", gradient_frames(17), small_cfg)  # nothing left to generate
    with pytest.raises(ValueError):
        pipe.vace("a cat", gradient_frames(5, 32, 32), small_cfg)  # wrong size


def test_vace_mask_encoding():
    mask = torch.ones(1, 17, 48, 64)
    mask[:, :9] = 0
    m = pl.vace_encode_mask(mask)
    assert m.shape == (64, 5, 6, 8)
    assert bool((m[:, :3] == 0).all()) and bool((m[:, 3:] == 1).all())  # 9 known frames = 3 latent frames


def test_vace_mask_follows_the_reference_time_sampling():
    # The reference resamples the mask in time with 'nearest-exact': latent i
    # reads frame floor((i + 0.5) * T / t). With 81 frames and 9 known frames,
    # only 2 of the 3 latent frames that hold known content are marked known.
    mask = torch.ones(1, 81, 16, 16)
    mask[:, :9] = 0
    m = pl.vace_encode_mask(mask)
    assert m.shape == (64, 21, 2, 2)
    assert [int(v) for v in m[0, :4, 0, 0]] == [0, 0, 1, 1]


def test_vace_frame_encoding_separates_known_and_generated(quiet_guard):
    from conftest import SimVAE

    video = torch.zeros(3, 17, 48, 64)
    video[:, :5] = 0.5
    mask = torch.ones(1, 17, 48, 64)
    mask[:, :5] = 0
    z = pl.vace_encode_frames(SimVAE(), video, mask)
    assert z.shape == (32, 5, 6, 8)
    assert float(z[:16, 0].abs().sum()) > 0 and float(z[16:].abs().sum()) == 0


def test_switching_mode_replaces_the_transformer(backend, quiet_guard, small_cfg):
    pipe = make(backend, quiet_guard)
    pipe.t2v("a cat", small_cfg)
    pipe.t2v("a cat", small_cfg)
    pipe.vace("a cat", None, small_cfg)
    assert backend.loads == ["t2v", "vace"]


def test_memory_guard_stops_between_denoising_steps(backend, small_cfg):
    guard = MemGuard(floor_mb=800, hard_floor_mb=0, probe=FakeRam([5000] * 8 + [700]), verbose=False)
    pipe = make(backend, guard)
    with pytest.raises(MemoryGuardStop, match="denoising step"):
        pipe.t2v("a cat", GenConfig(**{**small_cfg.__dict__, "steps": 30}))


def test_config_validation():
    for bad in (dict(width=650), dict(frames=80), dict(frames=3), dict(steps=0)):
        with pytest.raises(ValueError):
            GenConfig(**bad).validate()
    assert GenConfig().latent_shape == (16, 21, 44, 80)


def test_frame_conversions_round_trip():
    frames = gradient_frames(5)
    assert np.array_equal(pl.tensor_to_frames(pl.frames_to_tensor(frames, "cpu")), frames)
