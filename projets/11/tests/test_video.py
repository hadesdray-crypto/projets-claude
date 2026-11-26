import numpy as np
import pytest
from conftest import gradient_frames

from wanmini import video


def test_lab_round_trip_is_within_one_level():
    rng = np.random.default_rng(0)
    rgb = rng.integers(0, 256, (40, 50, 3), dtype=np.uint8)
    back = video.lab_to_rgb(video.rgb_to_lab(rgb))
    assert np.abs(back.astype(int) - rgb.astype(int)).max() <= 1


def test_lab_reference_values():
    lab = video.rgb_to_lab(np.array([[[255, 255, 255], [0, 0, 0], [255, 0, 0]]], dtype=np.uint8))[0]
    assert np.allclose(lab[0], [100, 0, 0], atol=0.1) and np.allclose(lab[1], [0, 0, 0], atol=0.1)
    assert np.allclose(lab[2], [53.24, 80.09, 67.20], atol=0.2)  # sRGB red in CIE Lab (D65)


def test_colour_correction_removes_a_drift():
    prev = gradient_frames(9)
    drift = np.clip(prev.astype(np.float32) * [1.0, 0.9, 0.85] + [12, 0, -6], 0, 255).astype(np.uint8)
    before = np.abs(drift.astype(float) - prev).mean()
    params = video.color_transfer_params(drift[:5], prev[:5])
    fixed = video.apply_color_transfer(drift, params, 1.0)
    after = np.abs(fixed.astype(float) - prev).mean()
    assert after < before * 0.35


def test_colour_correction_strength_zero_and_identity():
    frames = gradient_frames(4)
    params = video.color_transfer_params(frames, frames)
    assert video.apply_color_transfer(frames, params, 0.0) is frames
    same = video.apply_color_transfer(frames, params, 1.0)
    assert np.abs(same.astype(int) - frames.astype(int)).max() <= 1


def test_gain_is_limited():
    flat = np.full((2, 16, 16, 3), 128, np.uint8)
    _, gain, _ = video.color_transfer_params(flat, gradient_frames(2, 16, 16))
    assert (gain <= 1.25).all() and (gain >= 0.8).all()


def test_write_then_read_video(tmp_path):
    frames = gradient_frames(9)
    path = str(tmp_path / "a.mp4")
    video.write_video(frames, path)
    back = video.read_video(path)
    assert back.shape == frames.shape and video.video_size(path) == (64, 48)
    assert np.abs(back.astype(int) - frames.astype(int)).mean() < 6


@pytest.mark.parametrize("fade,expected", [(0, 30), (4, 22), (8, 14)])
def test_assembly_frame_count(tmp_path, fade, expected):
    paths, counts = [], []
    for i in range(3):
        p = str(tmp_path / f"s{i}.mp4")
        video.write_video(gradient_frames(10, shift=40 * i), p)
        paths.append(p)
        counts.append(10)
    out = str(tmp_path / "out.mp4")
    assert video.assemble(paths, counts, fade, out) == expected
    assert len(video.read_video(out)) == expected


def test_the_fade_blends_from_the_first_segment_to_the_second(tmp_path):
    a, b = np.full((12, 48, 64, 3), 40, np.uint8), np.full((12, 48, 64, 3), 200, np.uint8)
    pa, pb, out = str(tmp_path / "a.mp4"), str(tmp_path / "b.mp4"), str(tmp_path / "o.mp4")
    video.write_video(a, pa)
    video.write_video(b, pb)
    video.assemble([pa, pb], [12, 12], 8, out)
    levels = video.read_video(out).reshape(16, -1).mean(axis=1)
    assert abs(levels[0] - 40) < 4 and abs(levels[-1] - 200) < 4
    assert abs(levels[3] - 40) < 4 and abs(levels[12] - 200) < 4  # outside the 8 faded frames
    assert all(levels[i] <= levels[i + 1] + 1 for i in range(15)) and 60 < levels[8] < 180


def test_assembly_rejects_a_fade_longer_than_a_segment():
    with pytest.raises(ValueError):
        video.assembly_command(["a", "b"], [10, 4], 4, "o.mp4")


def test_load_image_covers_and_crops(tmp_path):
    from PIL import Image

    Image.fromarray(gradient_frames(1, 100, 300)[0]).save(tmp_path / "i.png")
    img = video.load_image(str(tmp_path / "i.png"), 64, 48)
    assert img.shape == (48, 64, 3) and img.dtype == np.uint8
    assert video.fit_frames(gradient_frames(2, 96, 128), 64, 48).shape == (2, 48, 64, 3)
