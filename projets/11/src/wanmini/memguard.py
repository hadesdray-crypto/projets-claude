"""RAM / VRAM watchdog with a clean stop below a floor of available RAM.

Two levels of protection:

* soft floor (default 800 MB): the watchdog thread raises a flag; the main
  thread calls :meth:`MemGuard.check` at every safe point (between tensors
  while loading, between denoising steps, before the VAE...) and gets a
  :class:`MemoryGuardStop` exception, so models are released and files closed.
* hard floor (default half of the soft floor): if the main thread is stuck in
  a long native call and RAM keeps falling, the watchdog ends the process
  itself. A dead process gives its memory back at once; a frozen PC does not.
"""

from __future__ import annotations

import json
import os
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field

MB = 1024 * 1024


class MemoryGuardStop(RuntimeError):
    """Raised at a safe point when available RAM went below the floor."""


@dataclass
class Sample:
    ram_available_mb: float
    process_rss_mb: float
    vram_allocated_mb: float = 0.0
    vram_reserved_mb: float = 0.0


def system_probe() -> Sample:
    """Read the real counters (psutil, and torch.cuda when CUDA is in use)."""
    import psutil

    vm = psutil.virtual_memory()
    rss = psutil.Process(os.getpid()).memory_info().rss
    alloc = reserved = 0.0
    try:
        import torch

        if torch.cuda.is_available() and torch.cuda.is_initialized():
            alloc = torch.cuda.memory_allocated() / MB
            reserved = torch.cuda.memory_reserved() / MB
    except Exception:  # torch missing or CUDA in a bad state: RAM still counts
        pass
    return Sample(vm.available / MB, rss / MB, alloc, reserved)


@dataclass
class PhaseStats:
    name: str
    seconds: float = 0.0
    ram_available_min_mb: float = float("inf")
    process_rss_peak_mb: float = 0.0
    vram_allocated_peak_mb: float = 0.0
    vram_reserved_peak_mb: float = 0.0

    def update(self, s: Sample) -> None:
        self.ram_available_min_mb = min(self.ram_available_min_mb, s.ram_available_mb)
        self.process_rss_peak_mb = max(self.process_rss_peak_mb, s.process_rss_mb)
        self.vram_allocated_peak_mb = max(self.vram_allocated_peak_mb, s.vram_allocated_mb)
        self.vram_reserved_peak_mb = max(self.vram_reserved_peak_mb, s.vram_reserved_mb)

    def as_dict(self) -> dict:
        d = dict(self.__dict__)
        for k, v in d.items():
            if isinstance(v, float):
                d[k] = None if v == float("inf") else round(v, 1)
        return d


@dataclass
class MemGuard:
    floor_mb: float = 800.0
    hard_floor_mb: float | None = None  # None -> floor_mb / 2 ; 0 disables
    interval_s: float = 0.25
    probe: callable = system_probe
    hard_exit: callable = None  # injected in tests; default os._exit(3)
    verbose: bool = True

    total: PhaseStats = field(default_factory=lambda: PhaseStats("total"))
    phases: list = field(default_factory=list)
    tripped: str | None = None
    _current: PhaseStats | None = None
    _thread: threading.Thread | None = None
    _stop_evt: threading.Event = field(default_factory=threading.Event)
    _lock: threading.Lock = field(default_factory=threading.Lock)
    _t0: float = field(default_factory=time.time)

    def __post_init__(self) -> None:
        if self.hard_floor_mb is None:
            self.hard_floor_mb = self.floor_mb / 2
        if self.hard_exit is None:
            self.hard_exit = lambda: os._exit(3)

    # ------------------------------------------------------------ sampling
    def sample(self) -> Sample:
        s = self.probe()
        with self._lock:
            self.total.update(s)
            if self._current is not None:
                self._current.update(s)
            if s.ram_available_mb < self.floor_mb and self.tripped is None:
                phase = self._current.name if self._current else "-"
                self.tripped = (
                    f"available RAM {s.ram_available_mb:.0f} MB is below the "
                    f"{self.floor_mb:.0f} MB floor (phase: {phase})"
                )
        return s

    def _run(self) -> None:
        while not self._stop_evt.wait(self.interval_s):
            s = self.sample()
            if self.hard_floor_mb and s.ram_available_mb < self.hard_floor_mb:
                print(
                    f"[memguard] EMERGENCY: available RAM {s.ram_available_mb:.0f} MB "
                    f"< hard floor {self.hard_floor_mb:.0f} MB, ending the process now.",
                    flush=True,
                )
                self.hard_exit()
                return

    def start(self) -> "MemGuard":
        if self._thread is None:
            self._stop_evt.clear()
            self._thread = threading.Thread(target=self._run, name="memguard", daemon=True)
            self._thread.start()
        return self

    def stop(self) -> None:
        if self._thread is not None:
            self._stop_evt.set()
            self._thread.join(timeout=2)
            self._thread = None
        self.total.seconds = time.time() - self._t0

    # --------------------------------------------------------- safe points
    def check(self, where: str = "") -> None:
        """Safe point: sample now and stop cleanly if the floor was crossed."""
        self.sample()
        if self.tripped is not None:
            raise MemoryGuardStop(f"{self.tripped}; stopped at: {where or 'safe point'}")

    def require(self, needed_mb: float, what: str) -> None:
        """Refuse to start a step that is known to need ``needed_mb`` of RAM."""
        s = self.sample()
        if self.tripped is not None:
            raise MemoryGuardStop(f"{self.tripped}; stopped before: {what}")
        if s.ram_available_mb - needed_mb < self.floor_mb:
            raise MemoryGuardStop(
                f"not starting '{what}': it needs about {needed_mb:.0f} MB of RAM, "
                f"only {s.ram_available_mb:.0f} MB are available and "
                f"{self.floor_mb:.0f} MB must stay free"
            )

    @contextmanager
    def phase(self, name: str):
        st = PhaseStats(name)
        t0 = time.time()
        with self._lock:
            self._current = st
        self.sample()
        try:
            yield st
        finally:
            self.sample()
            st.seconds = time.time() - t0
            with self._lock:
                self._current = None
                self.phases.append(st)
            if self.verbose:
                print(
                    f"[memguard] {name}: {st.seconds:.1f} s | min available RAM "
                    f"{st.ram_available_min_mb:.0f} MB | peak process RAM "
                    f"{st.process_rss_peak_mb:.0f} MB | peak VRAM "
                    f"{st.vram_allocated_peak_mb:.0f} MB",
                    flush=True,
                )

    # -------------------------------------------------------------- report
    def report(self) -> dict:
        self.total.seconds = time.time() - self._t0
        return {
            "floor_mb": self.floor_mb,
            "hard_floor_mb": self.hard_floor_mb,
            "stopped": self.tripped,
            "total": self.total.as_dict(),
            "phases": [p.as_dict() for p in self.phases],
        }

    def write_report(self, path: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(self.report(), f, indent=2)
