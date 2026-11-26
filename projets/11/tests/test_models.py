import base64
import json

import pytest
import torch
import torch.nn as nn
import torch.nn.functional as F
from safetensors.torch import save_file

from wanmini import models
from wanmini.stio import SafetensorsFile
from wanmini.vendor.wan21.modules import attention
from wanmini.vendor.wan21.modules.model import WanModel
from wanmini.vendor.wan21.modules.vace_model import VaceWanModel

TINY = dict(dim=48, ffn_dim=96, freq_dim=32, num_heads=4, num_layers=2, text_len=512, in_dim=16, out_dim=16, eps=1e-6)


def save_model(path, net, cfg, keep=None, class_name="WanModel"):
    sd = {k: v.to(torch.bfloat16) for k, v in net.state_dict().items() if keep is None or keep(k)}
    meta = {"config_base64": base64.b64encode(json.dumps(dict(cfg, _class_name=class_name)).encode()).decode()}
    save_file(sd, str(path), metadata=meta)
    return {k: v.float() for k, v in sd.items()}


def randomize(net):
    torch.manual_seed(1)
    for p in net.parameters():
        nn.init.normal_(p, std=0.05)
    return net.eval().requires_grad_(False)


def inputs(in_dim=16):
    torch.manual_seed(2)
    return torch.randn(in_dim, 3, 6, 8), torch.tensor([500.0]), torch.randn(5, 4096) * 0.05


def test_rope_table_is_the_one_the_reference_builds():
    net = WanModel(model_type="t2v", **TINY)
    assert torch.equal(models.rope_table(TINY["dim"], TINY["num_heads"]), net.freqs)


def test_attention_fallback_equals_plain_attention():
    torch.manual_seed(0)
    q, k, v = torch.randn(2, 9, 4, 8), torch.randn(2, 7, 4, 8), torch.randn(2, 7, 4, 8)
    got = attention.flash_attention(q, k, v, k_lens=torch.tensor([7, 7]))
    w = torch.softmax(torch.einsum("bqhc,bkhc->bhqk", q, k) / 8**0.5, dim=-1)
    assert torch.allclose(got, torch.einsum("bhqk,bkhc->bqhc", w, v), atol=1e-5)


def test_attention_fallback_refuses_what_it_cannot_do_exactly():
    q = torch.randn(1, 4, 2, 8)
    with pytest.raises(NotImplementedError):
        attention.flash_attention(q, q, q, k_lens=torch.tensor([3]))
    with pytest.raises(NotImplementedError):
        attention.flash_attention(q, q, q, window_size=(2, 2))


def test_t2v_transformer_streamed_from_a_file_gives_the_same_output(tmp_path):
    ref = randomize(WanModel(model_type="t2v", **TINY))
    rounded = save_model(tmp_path / "t2v.safetensors", ref, dict(TINY, model_type="t2v"))
    ref.load_state_dict(rounded)
    net = models.build_dit(str(tmp_path / "t2v.safetensors"), "cpu", chunk_bytes=1000)
    assert all(p.dtype == torch.float32 and p.device.type == "cpu" for p in net.parameters())
    x, t, ctx = inputs()
    with torch.no_grad():
        assert torch.equal(net([x], t=t, context=[ctx], seq_len=36)[0], ref([x], t=t, context=[ctx], seq_len=36)[0])


def test_inp_transformer_config_comes_from_the_file(tmp_path):
    cfg = dict(TINY, model_type="i2v", in_dim=36)
    ref = randomize(WanModel(**cfg))
    ref.load_state_dict(save_model(tmp_path / "inp.safetensors", ref, cfg))
    net = models.build_dit(str(tmp_path / "inp.safetensors"), "cpu")
    assert net.model_type == "i2v" and net.patch_embedding.weight.shape[1] == 36
    x, t, ctx = inputs()
    y, clip = torch.randn(20, 3, 6, 8), torch.randn(1, 257, 1280)
    with torch.no_grad():
        a = net([x], t=t, context=[ctx], seq_len=36, y=[y], clip_fea=clip)[0]
        b = ref([x], t=t, context=[ctx], seq_len=36, y=[y], clip_fea=clip)[0]
    assert torch.equal(a, b)


def test_vace_is_the_base_file_plus_the_module_file(tmp_path):
    cfg = dict(TINY, vace_layers=[0], vace_in_dim=96)
    ref = randomize(VaceWanModel(**cfg))
    is_module = lambda k: k.startswith(("vace_blocks.", "vace_patch_embedding."))
    rounded = save_model(tmp_path / "base.safetensors", ref, dict(TINY, model_type="t2v"), keep=lambda k: not is_module(k))
    rounded.update(save_model(tmp_path / "module.safetensors", ref, dict(cfg, model_type="t2v"), keep=is_module,
                              class_name="VaceWanModel"))
    ref.load_state_dict(rounded)
    net = models.build_dit(str(tmp_path / "base.safetensors"), "cpu", vace_module_path=str(tmp_path / "module.safetensors"))
    x, t, ctx = inputs()
    z = torch.randn(96, 3, 6, 8)
    with torch.no_grad():
        a = net([x], t=t, context=[ctx], seq_len=36, vace_context=[z])[0]
        b = ref([x], t=t, context=[ctx], seq_len=36, vace_context=[z])[0]
        c = net([x], t=t, context=[ctx], seq_len=36, vace_context=[z * 0])[0]
    assert torch.equal(a, b) and not torch.equal(a, c)


def test_a_missing_tensor_is_reported(tmp_path):
    ref = randomize(WanModel(model_type="t2v", **TINY))
    save_model(tmp_path / "m.safetensors", ref, dict(TINY, model_type="t2v"), keep=lambda k: k != "head.head.bias")
    with pytest.raises(RuntimeError, match="missing"):
        models.build_dit(str(tmp_path / "m.safetensors"), "cpu")


def test_a_wrong_shape_is_reported(tmp_path):
    ref = randomize(WanModel(model_type="t2v", **TINY))
    save_model(tmp_path / "m.safetensors", ref, dict(TINY, model_type="t2v", dim=96))
    with pytest.raises(ValueError, match="expects"):
        models.build_dit(str(tmp_path / "m.safetensors"), "cpu")


def test_loading_stops_cleanly_when_ram_is_short(tmp_path):
    from conftest import FakeRam

    from wanmini.memguard import MemGuard, MemoryGuardStop

    ref = randomize(WanModel(model_type="t2v", **TINY))
    save_model(tmp_path / "m.safetensors", ref, dict(TINY, model_type="t2v"))
    guard = MemGuard(floor_mb=800, probe=FakeRam([5000] * 10 + [500]), verbose=False)
    with pytest.raises(MemoryGuardStop, match="loading transformer"):
        models.build_dit(str(tmp_path / "m.safetensors"), "cpu", guard)


def test_int8_linear_equals_the_dequantized_layer():
    torch.manual_seed(0)
    data = torch.randint(-127, 128, (6, 10), dtype=torch.int8)
    scale = torch.rand(6, 1) * 0.01
    x = torch.randn(3, 10)
    layer = models.Int8Linear(data, scale)
    assert torch.allclose(layer(x), F.linear(x, data.float() * scale))
    assert layer.data.dtype == torch.int8  # stays int8 between calls


def test_quantized_layers_are_installed_from_data_and_scale():
    net = nn.Module()
    net.proj = nn.Linear(10, 6, bias=False)
    net.table = nn.Embedding(4, 6)
    data, scale = torch.randint(-5, 5, (6, 10), dtype=torch.int8), torch.full((6, 1), 0.5)
    models._install_quantized(net, "proj", {"_data": data, "_scale": scale}, torch.float32)
    assert isinstance(net.proj, models.Int8Linear)
    tdata, tscale = torch.randint(-5, 5, (4, 6), dtype=torch.int8), torch.full((4, 1), 0.25)
    models._install_quantized(net, "table", {"_data": tdata, "_scale": tscale}, torch.float32)
    assert torch.equal(net.table.weight, tdata.float() * 0.25)
    with pytest.raises(ValueError):
        models._install_quantized(net, "table", {"_data": data, "_scale": scale}, torch.float32)


def test_row_lookup_keeps_the_table_dtype_and_casts_the_rows():
    table = torch.randn(20, 8).to(torch.bfloat16)
    look = models.RowLookup(table, torch.float32)
    out = look(torch.tensor([[1, 5, 5]]))
    assert out.dtype == torch.float32 and look.weight.dtype == torch.bfloat16
    assert torch.equal(out[0, 1], table[5].float())
