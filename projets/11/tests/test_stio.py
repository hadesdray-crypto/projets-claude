import json
import struct

import pytest
import torch
from safetensors.torch import save_file

from wanmini.stio import SafetensorsFile


def make(tmp_path, metadata=None):
    torch.manual_seed(0)
    tensors = {
        "a.weight": torch.randn(37, 11),
        "b": torch.randn(1000, 33).to(torch.bfloat16),
        "q._data": torch.randint(-127, 127, (64, 20), dtype=torch.int8),
        "half": torch.randn(5, 5).half(),
        "ids": torch.arange(12, dtype=torch.int64).reshape(3, 4),
        "scalar": torch.tensor(3.5),
        "empty": torch.zeros(0, 4),
    }
    path = str(tmp_path / "w.safetensors")
    save_file(tensors, path, metadata=metadata)
    return path, tensors


@pytest.mark.parametrize("chunk", [7, 64, 4096, 1 << 26])
def test_every_tensor_is_read_exactly_whatever_the_chunk_size(tmp_path, chunk):
    path, tensors = make(tmp_path)
    st = SafetensorsFile(path, chunk_bytes=chunk)
    assert set(st.keys()) == set(tensors)
    for name, ref in tensors.items():
        got = st.read(name)
        assert got.dtype == ref.dtype and got.shape == ref.shape
        assert torch.equal(got, ref)


def test_buffer_never_exceeds_the_chunk_size(tmp_path):
    path, _ = make(tmp_path)
    st = SafetensorsFile(path, chunk_bytes=256)
    for name in st.keys():
        st.read(name)
    assert len(st._buf) <= 256


def test_dtype_conversion_matches_torch(tmp_path):
    path, tensors = make(tmp_path)
    st = SafetensorsFile(path, chunk_bytes=100)
    got = st.read("b", dtype=torch.float32)
    assert got.dtype == torch.float32 and torch.equal(got, tensors["b"].float())


def test_results_do_not_alias_the_internal_buffer(tmp_path):
    path, tensors = make(tmp_path)
    st = SafetensorsFile(path)
    first = st.read("a.weight")
    st.read("b")
    assert torch.equal(first, tensors["a.weight"])


def test_iteration_follows_file_order_and_calls_the_safe_point(tmp_path):
    path, tensors = make(tmp_path)
    st = SafetensorsFile(path)
    seen = []
    names = [n for n, _ in st.iter_tensors(on_tensor=lambda e: seen.append(e.name))]
    assert names == seen and sorted(names) == sorted(tensors)
    starts = [st.entries[n].start for n in names]
    assert starts == sorted(starts)


def test_metadata_plain_and_base64(tmp_path):
    import base64

    cfg = {"dim": 1536, "in_dim": 36}
    path, _ = make(tmp_path, {"config_base64": base64.b64encode(json.dumps(cfg).encode()).decode(), "plain": "[1, 2]"})
    st = SafetensorsFile(path)
    assert st.meta_json("config") == cfg and st.meta_json("plain") == [1, 2] and st.meta_json("none") is None


def test_rejects_files_that_are_not_safetensors(tmp_path):
    bad = tmp_path / "bad.safetensors"
    bad.write_bytes(struct.pack("<Q", 10**12) + b"xx")
    with pytest.raises(ValueError):
        SafetensorsFile(str(bad))


def test_truncated_file_is_detected(tmp_path):
    path, _ = make(tmp_path)
    data = open(path, "rb").read()
    open(path, "wb").write(data[:-50])
    st = SafetensorsFile(path)
    last = st.in_file_order()[-1].name
    with pytest.raises(IOError):
        st.read(last)


def test_streaming_does_not_accumulate_ram(tmp_path):
    """Simulation of a GPU load: the destination is the 'meta' device (no
    storage), so any growth of the process is the reader's own cost."""
    import gc

    import psutil

    path = str(tmp_path / "big.safetensors")
    save_file({f"t{i}": torch.zeros(16 * 1024 * 1024, dtype=torch.uint8) for i in range(6)}, path)  # 96 MB
    gc.collect()
    proc = psutil.Process()
    st = SafetensorsFile(path, chunk_bytes=1024 * 1024)
    before = proc.memory_info().rss
    peak = before
    for _name, t in st.iter_tensors(device="meta"):
        assert t.device.type == "meta"
        peak = max(peak, proc.memory_info().rss)
    assert (peak - before) / 2**20 < 24  # far below the 96 MB that were read
