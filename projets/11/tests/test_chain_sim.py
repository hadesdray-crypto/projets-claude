"""Long-video chaining simulated on CPU (toy networks, real ffmpeg)."""

import json
import os

import numpy as np
import pytest
from conftest import FakeRam, gradient_frames

from wanmini import chain as ch
from wanmini import video
from wanmini.memguard import MemGuard
from wanmini.pipeline import Pipeline

PROMPTS = ["a fox walks", "the fox runs", "the fox jumps"]


def make(backend, guard, tmp_path):
    return Pipeline(backend, "cpu", guard, cache_dir=str(tmp_path / "cache"), log=lambda *_: None)


def run(pipe, tmp_path, cfg, chain_cfg, prompts=PROMPTS, image=None):
    return ch.run_chain(pipe, prompts, cfg, chain_cfg, str(tmp_path / "seg"), str(tmp_path / "out.mp4"),
                        image=image, log=lambda *_: None)


def test_scenario_file(tmp_path):
    p = tmp_path / "s.txt"
    p.write_text("# title\n\nfirst line\n  second line  \n#x\n", encoding="utf-8")
    assert ch.read_scenario(str(p)) == ["first line", "second line"]
    p.write_text("# nothing\n", encoding="utf-8")
    with pytest.raises(ValueError):
        ch.read_scenario(str(p))


def test_one_minute_plans():
    assert ch.planned_frames(12, 81, 1) == 961  # inp: 12 segments reach 60 s at 16 fps
    assert ch.planned_frames(14, 81, 9) == 1017  # vace, overlap 9: 14 segments
    assert ch.planned_frames(13, 81, 9) < 960


def test_chain_config_rules():
    assert ch.ChainConfig(mode="inp", overlap=9).resolved().overlap == 1
    assert ch.ChainConfig(mode="inp").resolved().fade == 0
    assert ch.ChainConfig(mode="vace", overlap=9).resolved().fade == 9
    for bad in (dict(mode="x"), dict(mode="vace", overlap=8), dict(mode="vace", overlap=5, fade=6)):
        with pytest.raises(ValueError):
            ch.ChainConfig(**bad).resolved()


def test_vace_chain_end_to_end(backend, quiet_guard, small_cfg, tmp_path):
    pipe = make(backend, quiet_guard, tmp_path)
    calls = []
    original = pipe.vace
    pipe.vace = lambda prompt, known, cfg: (calls.append((prompt, None if known is None else known.copy(), cfg.seed)),
                                            original(prompt, known, cfg))[1]
    summary = run(pipe, tmp_path, small_cfg, ch.ChainConfig(mode="vace", overlap=5))
    expected = ch.planned_frames(3, 17, 5)
    assert summary["stopped"] is None and summary["segments_done"] == 3 and summary["frames"] == expected == 41
    assert len(video.read_video(str(tmp_path / "out.mp4"))) == expected
    assert backend.encoded == [PROMPTS + ["bad"]]  # every prompt in one pass, before any segment
    assert [c[0] for c in calls] == PROMPTS and [c[2] for c in calls] == [3, 4, 5]
    assert calls[0][1] is None and calls[1][1].shape == (5, 48, 64, 3)
    tail1 = np.load(str(tmp_path / "seg" / "segment_001.tail.npz"))["frames"]
    assert np.array_equal(calls[1][1], tail1)  # segment 2 continues the exact last frames of segment 1
    assert pipe._dit is None  # models released at the end


def test_inp_chain_starts_with_t2v_then_uses_the_last_image(backend, quiet_guard, small_cfg, tmp_path):
    pipe = make(backend, quiet_guard, tmp_path)
    starts = []
    original = pipe.inp
    pipe.inp = lambda prompt, image, cfg: (starts.append(image.copy()), original(prompt, image, cfg))[1]
    summary = run(pipe, tmp_path, small_cfg, ch.ChainConfig(mode="inp"), prompts=PROMPTS[:2])
    assert backend.loads == ["t2v", "inp"] and summary["frames"] == 33
    tail1 = np.load(str(tmp_path / "seg" / "segment_001.tail.npz"))["frames"]
    assert tail1.shape == (1, 48, 64, 3) and np.array_equal(starts[0], tail1[-1])
    assert len(video.read_video(str(tmp_path / "out.mp4"))) == 33


def test_inp_chain_with_a_start_image(backend, quiet_guard, small_cfg, tmp_path):
    pipe = make(backend, quiet_guard, tmp_path)
    summary = run(pipe, tmp_path, small_cfg, ch.ChainConfig(mode="inp"), prompts=PROMPTS[:2], image=gradient_frames(1)[0])
    assert backend.loads == ["inp"] and summary["frames"] == 33


def test_resume_keeps_finished_segments(backend, quiet_guard, small_cfg, tmp_path):
    cfg = ch.ChainConfig(mode="vace", overlap=5)
    run(make(backend, quiet_guard, tmp_path), tmp_path, small_cfg, cfg)
    first = open(tmp_path / "seg" / "segment_002.mp4", "rb").read()
    pipe = make(backend, quiet_guard, tmp_path)
    pipe.vace = lambda *a, **k: pytest.fail("a finished segment was generated again")
    summary = run(pipe, tmp_path, small_cfg, cfg)
    assert summary["segments_done"] == 3 and summary["frames"] == 41
    assert open(tmp_path / "seg" / "segment_002.mp4", "rb").read() == first


def test_changed_settings_restart_from_segment_one(backend, quiet_guard, small_cfg, tmp_path):
    cfg = ch.ChainConfig(mode="vace", overlap=5)
    run(make(backend, quiet_guard, tmp_path), tmp_path, small_cfg, cfg)
    pipe = make(backend, quiet_guard, tmp_path)
    made = []
    original = pipe.vace
    pipe.vace = lambda prompt, known, c: (made.append(prompt), original(prompt, known, c))[1]
    run(pipe, tmp_path, small_cfg, cfg, prompts=PROMPTS[:2] + ["another ending"])
    assert len(made) == 3


def test_memory_stop_keeps_segments_then_resume_finishes(backend, small_cfg, tmp_path):
    cfg = ch.ChainConfig(mode="vace", overlap=5)
    # RAM is fine during segment 1, then falls below 800 MB when segment 2 starts
    probe = FakeRam([5000])
    guard = MemGuard(floor_mb=800, hard_floor_mb=0, probe=probe, verbose=False)
    pipe = make(backend, guard, tmp_path)
    started = []
    original = pipe.vace

    def vace(prompt, known, c):
        started.append(prompt)
        if len(started) == 2:
            probe.values = [600]
        return original(prompt, known, c)

    pipe.vace = vace
    summary = run(pipe, tmp_path, small_cfg, cfg)
    assert summary["stopped"] and "800 MB floor" in summary["stopped"]
    assert summary["segments_done"] == 1 and summary["output"] is None
    assert not os.path.exists(tmp_path / "out.mp4") and pipe._dit is None
    state = json.load(open(tmp_path / "seg" / ch.STATE_FILE))
    assert len(state["segments"]) == summary["segments_done"]
    # same command again, RAM is fine now
    from conftest import SimBackend

    again = make(SimBackend(), MemGuard(floor_mb=1, hard_floor_mb=0, verbose=False), tmp_path)
    summary2 = run(again, tmp_path, small_cfg, cfg)
    assert summary2["stopped"] is None and summary2["frames"] == 41


def test_colour_correction_is_applied_between_segments(backend, quiet_guard, small_cfg, tmp_path, monkeypatch):
    seen = []
    real = video.color_transfer_params
    monkeypatch.setattr(video, "color_transfer_params", lambda new, prev: (seen.append((new.shape, prev.shape)), real(new, prev))[1])
    run(make(backend, quiet_guard, tmp_path), tmp_path, small_cfg, ch.ChainConfig(mode="vace", overlap=5), prompts=PROMPTS[:2])
    assert seen == [((5, 48, 64, 3), (5, 48, 64, 3))]
    seen.clear()
    run(make(backend, quiet_guard, tmp_path), tmp_path, small_cfg,
        ch.ChainConfig(mode="vace", overlap=5, color_strength=0.0), prompts=PROMPTS[:2])
    assert seen == []


def test_fade_shorter_than_overlap_trims_the_segments(backend, quiet_guard, small_cfg, tmp_path):
    summary = run(make(backend, quiet_guard, tmp_path), tmp_path, small_cfg,
                  ch.ChainConfig(mode="vace", overlap=5, fade=2), prompts=PROMPTS[:2])
    assert summary["frames"] == 29  # same length whatever the fade
    assert len(video.read_video(str(tmp_path / "seg" / "segment_002.mp4"))) == 14  # 17 - (5 - 2)
