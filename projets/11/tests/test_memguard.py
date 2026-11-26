import time

import pytest
from conftest import FakeRam

from wanmini.memguard import MemGuard, MemoryGuardStop


def test_no_stop_above_the_floor():
    g = MemGuard(floor_mb=800, probe=FakeRam([5000, 3000, 900]), verbose=False)
    for _ in range(5):
        g.check("step")
    assert g.tripped is None and g.total.ram_available_min_mb == 900


def test_clean_stop_below_800_mb():
    g = MemGuard(floor_mb=800, probe=FakeRam([5000, 799]), verbose=False)
    g.check("first")
    with pytest.raises(MemoryGuardStop) as e:
        g.check("denoising step 3/30")
    assert "799" in str(e.value) and "denoising step 3/30" in str(e.value)


def test_the_stop_is_sticky_even_if_ram_comes_back():
    g = MemGuard(floor_mb=800, probe=FakeRam([700, 6000, 6000]), verbose=False)
    with pytest.raises(MemoryGuardStop):
        g.check("a")
    with pytest.raises(MemoryGuardStop):
        g.check("b")


def test_require_refuses_a_step_that_would_cross_the_floor():
    g = MemGuard(floor_mb=800, probe=FakeRam([3000]), verbose=False)
    g.require(2000, "small model")
    with pytest.raises(MemoryGuardStop) as e:
        g.require(2500, "big model")
    assert "big model" in str(e.value)
    assert g.tripped is None  # a refusal is not a crossing of the floor


def test_background_thread_sees_a_drop_between_safe_points():
    g = MemGuard(floor_mb=800, hard_floor_mb=0, interval_s=0.01, probe=FakeRam([5000, 5000, 600, 5000]), verbose=False)
    g.start()
    time.sleep(0.2)
    g.stop()
    with pytest.raises(MemoryGuardStop):
        g.check("next safe point")


def test_hard_floor_ends_the_process_from_the_thread():
    fired = []
    g = MemGuard(floor_mb=800, interval_s=0.01, probe=FakeRam([5000, 300]), hard_exit=lambda: fired.append(1), verbose=False)
    assert g.hard_floor_mb == 400
    g.start()
    time.sleep(0.2)
    g.stop()
    assert fired == [1]


def test_hard_floor_does_not_fire_between_the_two_floors():
    fired = []
    g = MemGuard(floor_mb=800, interval_s=0.01, probe=FakeRam([5000, 500]), hard_exit=lambda: fired.append(1), verbose=False)
    g.start()
    time.sleep(0.1)
    g.stop()
    assert fired == [] and g.tripped is not None


def test_phases_and_report(tmp_path):
    g = MemGuard(floor_mb=800, probe=FakeRam([5000, 4000, 2000, 4500]), verbose=False)
    with g.phase("load"):
        g.check("x")
    rep = g.report()
    assert rep["phases"][0]["name"] == "load" and rep["phases"][0]["ram_available_min_mb"] == 2000
    assert rep["stopped"] is None
    g.write_report(str(tmp_path / "r.json"))
    assert (tmp_path / "r.json").read_text().startswith("{")
