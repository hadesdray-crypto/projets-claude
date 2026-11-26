"""Streaming safetensors reader: disk -> device, one small buffer at a time.

The usual loaders build the whole state dict in system RAM (or memory-map the
file and let the OS page it in) before anything goes to the GPU. Here every
tensor is read through one reusable buffer of at most ``chunk_bytes`` and
copied straight to its final device, so the private RAM used while loading a
6 GB file stays around the size of that buffer.

The file format is public and simple: 8 bytes (little-endian length N),
N bytes of JSON header, then raw little-endian tensor data.
"""

from __future__ import annotations

import base64
import json
import struct
from dataclasses import dataclass

import torch

DTYPES = {
    "F64": torch.float64,
    "F32": torch.float32,
    "F16": torch.float16,
    "BF16": torch.bfloat16,
    "I64": torch.int64,
    "I32": torch.int32,
    "I16": torch.int16,
    "I8": torch.int8,
    "U8": torch.uint8,
    "BOOL": torch.bool,
}

DEFAULT_CHUNK = 64 * 1024 * 1024


@dataclass(frozen=True)
class Entry:
    name: str
    dtype: torch.dtype
    shape: tuple
    start: int  # absolute offset in the file
    nbytes: int

    @property
    def numel(self) -> int:
        n = 1
        for s in self.shape:
            n *= s
        return n


def read_header(path: str) -> tuple[dict, dict, int]:
    """Return (raw header dict without metadata, metadata dict, data offset)."""
    with open(path, "rb") as f:
        raw = f.read(8)
        if len(raw) != 8:
            raise ValueError(f"{path}: not a safetensors file (too short)")
        (n,) = struct.unpack("<Q", raw)
        if n <= 0 or n > 200 * 1024 * 1024:
            raise ValueError(f"{path}: not a safetensors file (header size {n})")
        header = json.loads(f.read(n).decode("utf-8"))
    meta = header.pop("__metadata__", None) or {}
    return header, meta, 8 + n


class SafetensorsFile:
    """Random-access, low-RAM view of one ``.safetensors`` file."""

    def __init__(self, path: str, chunk_bytes: int = DEFAULT_CHUNK):
        self.path = path
        self.chunk_bytes = int(chunk_bytes)
        header, self.metadata, base = read_header(path)
        self.entries: dict[str, Entry] = {}
        for name, info in header.items():
            if info["dtype"] not in DTYPES:
                raise ValueError(f"{path}: unsupported dtype {info['dtype']} for {name}")
            a, b = info["data_offsets"]
            e = Entry(name, DTYPES[info["dtype"]], tuple(info["shape"]), base + a, b - a)
            if e.numel * torch.empty(0, dtype=e.dtype).element_size() != e.nbytes:
                raise ValueError(f"{path}: size mismatch for {name}")
            self.entries[name] = e
        self._buf = bytearray(0)

    # ------------------------------------------------------------ metadata
    def meta_json(self, key: str):
        """Decode a JSON metadata value stored plainly or as ``<key>_base64``."""
        if key + "_base64" in self.metadata:
            return json.loads(base64.b64decode(self.metadata[key + "_base64"]).decode("utf-8"))
        if key in self.metadata:
            return json.loads(self.metadata[key])
        return None

    def keys(self):
        return self.entries.keys()

    def in_file_order(self, names=None) -> list[Entry]:
        es = self.entries.values() if names is None else [self.entries[n] for n in names]
        return sorted(es, key=lambda e: e.start)

    # ------------------------------------------------------------- reading
    def read(self, name: str, device="cpu", dtype: torch.dtype | None = None, fh=None) -> torch.Tensor:
        """Read one tensor to ``device``; ``dtype`` converts on the fly.

        The returned tensor never aliases the internal buffer.
        """
        e = self.entries[name]
        out_dtype = e.dtype if dtype is None else dtype
        out = torch.empty(e.numel, dtype=out_dtype, device=device)
        if e.nbytes == 0:
            return out.reshape(e.shape)
        item = e.nbytes // e.numel
        step = max(item, (min(self.chunk_bytes, e.nbytes) // item) * item)
        if len(self._buf) < step:
            self._buf = bytearray(step)
        view = memoryview(self._buf)
        close = fh is None
        f = open(self.path, "rb", buffering=0) if fh is None else fh
        try:
            f.seek(e.start)
            done = 0
            while done < e.nbytes:
                n = min(step, e.nbytes - done)
                got = f.readinto(view[:n])
                if got != n:  # short read: finish the chunk
                    while got < n:
                        more = f.readinto(view[got:n])
                        if not more:
                            raise IOError(f"{self.path}: unexpected end of file in {name}")
                        got += more
                src = torch.frombuffer(view[:n], dtype=e.dtype)
                i = done // item
                # one copy: buffer -> final device (and final dtype)
                out[i : i + src.numel()].copy_(src)
                del src
                done += n
        finally:
            if close:
                f.close()
        return out.reshape(e.shape)

    def iter_tensors(self, device="cpu", names=None, dtype_fn=None, on_tensor=None):
        """Yield ``(name, tensor)`` in file order (sequential disk access).

        ``dtype_fn(entry)`` may return a target dtype (or None to keep it);
        ``on_tensor(entry)`` is called before each read (memory safe point).
        """
        with open(self.path, "rb", buffering=0) as f:
            for e in self.in_file_order(names):
                if on_tensor is not None:
                    on_tensor(e)
                dt = dtype_fn(e) if dtype_fn is not None else None
                yield e.name, self.read(e.name, device=device, dtype=dt, fh=f)
