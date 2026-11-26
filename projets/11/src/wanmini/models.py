"""Build the Wan 2.1 networks and fill them straight from the weight files.

Every network is first created on the ``meta`` device (shapes only, no
memory), then each tensor is streamed from disk to its final device by
:mod:`wanmini.stio`. System RAM never holds a full copy of a model.

The network definitions are the unmodified Wan 2.1 reference classes stored in
``wanmini/vendor/wan21`` (Apache 2.0).
"""

from __future__ import annotations

import gc
import os

import torch
import torch.nn as nn
import torch.nn.functional as F

from .stio import SafetensorsFile

MB = 1024 * 1024
DIT_CONFIG_KEYS = (
    "model_type", "in_dim", "dim", "ffn_dim", "freq_dim", "num_heads",
    "num_layers", "out_dim", "text_len", "eps",
)
DIT_1_3B_DEFAULTS = dict(
    model_type="t2v", in_dim=16, dim=1536, ffn_dim=8960, freq_dim=256,
    num_heads=12, num_layers=30, out_dim=16, text_len=512, eps=1e-6,
)


# --------------------------------------------------------------- helpers
def release(*objects) -> None:
    """Drop references held by the caller's list and give memory back."""
    del objects
    gc.collect()
    if torch.cuda.is_available() and torch.cuda.is_initialized():
        torch.cuda.empty_cache()


def _resolve(root: nn.Module, name: str):
    parent = root
    parts = name.split(".")
    for p in parts[:-1]:
        parent = getattr(parent, p)
    return parent, parts[-1]


def assign_tensor(root: nn.Module, name: str, tensor: torch.Tensor) -> None:
    """Install ``tensor`` as parameter/buffer ``name`` (shape is checked)."""
    parent, leaf = _resolve(root, name)
    if leaf in parent._parameters:
        old = parent._parameters[leaf]
        if old is not None and tuple(old.shape) != tuple(tensor.shape):
            raise ValueError(f"{name}: file has {tuple(tensor.shape)}, model expects {tuple(old.shape)}")
        parent._parameters[leaf] = nn.Parameter(tensor, requires_grad=False)
    elif leaf in parent._buffers:
        parent._buffers[leaf] = tensor
    else:
        raise KeyError(name)


def float_to(dtype):
    """dtype_fn for stio: floating tensors -> ``dtype``, others unchanged."""
    return lambda entry: dtype if entry.dtype.is_floating_point else None


def preflight(path_or_bytes, device, guard, what: str, factor: float = 1.0) -> None:
    """Refuse a load that cannot fit (RAM when on CPU, VRAM when on CUDA)."""
    size = path_or_bytes if isinstance(path_or_bytes, (int, float)) else os.path.getsize(path_or_bytes)
    need_mb = size * factor / MB
    device = torch.device(device)
    if device.type == "cpu":
        if guard is not None:
            guard.require(need_mb, what)
    elif device.type == "cuda":
        free, _total = torch.cuda.mem_get_info(device)
        if free / MB < need_mb + 256:
            raise RuntimeError(
                f"not enough free VRAM for {what}: about {need_mb:.0f} MB needed, {free / MB:.0f} MB free"
            )
        if guard is not None:
            guard.check(what)


def stream_into(model, st: SafetensorsFile, device, guard=None, dtype_fn=None, keep=None, what="weights") -> set:
    """Stream the tensors of ``st`` into ``model``. Returns the loaded names."""
    names = [n for n in st.keys() if keep is None or keep(n)]
    on_tensor = (lambda e: guard.check(f"loading {what}")) if guard is not None else None
    loaded = set()
    for name, tensor in st.iter_tensors(device=device, names=names, dtype_fn=dtype_fn, on_tensor=on_tensor):
        assign_tensor(model, name, tensor)
        loaded.add(name)
    return loaded


def meta_leftovers(model: nn.Module, allow_prefixes=()) -> list:
    """Names of parameters/buffers that never received real data."""
    left = []
    for name, t in list(model.named_parameters()) + list(model.named_buffers()):
        if t.device.type == "meta" and not name.startswith(tuple(allow_prefixes)):
            left.append(name)
    return left


def _finish(model, what: str, allow_prefixes=()):
    left = meta_leftovers(model, allow_prefixes)
    if left:
        raise RuntimeError(f"{what}: {len(left)} tensors missing in the weight file(s), e.g. {left[:3]}")
    return model.eval().requires_grad_(False)


# ------------------------------------------------------------------- DiT
def rope_table(dim: int, num_heads: int) -> torch.Tensor:
    """Same rotary table as WanModel.__init__ builds (kept out of 'meta')."""
    from .vendor.wan21.modules.model import rope_params

    d = dim // num_heads
    return torch.cat(
        [rope_params(1024, d - 4 * (d // 6)), rope_params(1024, 2 * (d // 6)), rope_params(1024, 2 * (d // 6))],
        dim=1,
    )


def dit_config(st: SafetensorsFile) -> dict:
    cfg = dict(DIT_1_3B_DEFAULTS)
    meta = st.meta_json("config") or {}
    cfg.update({k: meta[k] for k in DIT_CONFIG_KEYS if k in meta})
    return cfg


def build_dit(base_path: str, device, guard=None, vace_module_path: str | None = None, chunk_bytes=None):
    """Wan 2.1 transformer (t2v / Fun InP) or base + VACE module, in float32.

    The reference network asserts float32 parameters in several places and
    relies on autocast for speed, so bf16 files are widened on the device.
    """
    from .vendor.wan21.modules.model import WanModel
    from .vendor.wan21.modules.vace_model import VaceWanModel

    kw = {} if chunk_bytes is None else {"chunk_bytes": chunk_bytes}
    base = SafetensorsFile(base_path, **kw)
    cfg = dit_config(base)
    files = [base]
    if vace_module_path is not None:
        module = SafetensorsFile(vace_module_path, **kw)
        mcfg = module.meta_json("config") or {}
        cfg.update(
            model_type="vace",
            vace_layers=mcfg.get("vace_layers"),
            vace_in_dim=mcfg.get("vace_in_dim", 96),
        )
        files.append(module)
    total = sum(os.path.getsize(f.path) for f in files)
    preflight(total, device, guard, "transformer", factor=2.0)  # bf16 on disk -> float32
    with torch.device("meta"):
        model = (VaceWanModel if vace_module_path else WanModel)(**cfg)
    model.freqs = rope_table(cfg["dim"], cfg["num_heads"])
    for st in files:
        stream_into(model, st, device, guard, float_to(torch.float32), what="transformer")
    return _finish(model, "transformer")


# ------------------------------------------------------------------- VAE
def build_vae(path: str, device, guard=None):
    """Reference WanVAE wrapper, its weights streamed from a safetensors file."""
    from .vendor.wan21.modules import vae as vae_mod

    preflight(path, device, guard, "VAE")

    def _from_safetensors(pretrained_path=None, z_dim=None, device="cpu", **kwargs):
        cfg = dict(dim=96, z_dim=z_dim, dim_mult=[1, 2, 4, 4], num_res_blocks=2, attn_scales=[],
                   temperal_downsample=[False, True, True], dropout=0.0)
        cfg.update(**kwargs)
        with torch.device("meta"):
            net = vae_mod.WanVAE_(**cfg)
        stream_into(net, SafetensorsFile(pretrained_path), target, guard, float_to(torch.float32), what="VAE")
        return _finish(net, "VAE")

    target = torch.device(device)
    original = vae_mod._video_vae
    vae_mod._video_vae = _from_safetensors
    try:
        return vae_mod.WanVAE(vae_pth=path, device=target)
    finally:
        vae_mod._video_vae = original


# ------------------------------------------------------------ CLIP image
def build_clip_visual(path: str, device, guard=None):
    """Image tower of the Wan CLIP only: ``textual.*`` tensors are never read."""
    from .vendor.wan21.modules import clip as clip_mod

    st = SafetensorsFile(path)
    visual_bytes = sum(e.nbytes for n, e in st.entries.items() if n.startswith("visual."))
    preflight(visual_bytes, device, guard, "CLIP image encoder", factor=2.0)
    model, transforms = clip_mod.clip_xlm_roberta_vit_h_14(
        pretrained=False, return_transforms=True, return_tokenizer=False,
        dtype=torch.float32, device="meta",
    )
    stream_into(model, st, device, guard, float_to(torch.float32),
                keep=lambda n: n.startswith("visual."), what="CLIP image encoder")
    _finish(model.visual, "CLIP image encoder")
    wrapper = object.__new__(clip_mod.CLIPModel)  # skip the .pth-loading constructor
    wrapper.model = model.eval().requires_grad_(False)
    wrapper.transforms = transforms
    wrapper.dtype = torch.float16
    wrapper.device = torch.device(device)
    return wrapper


# ---------------------------------------------------------- text encoder
class Int8Linear(nn.Module):
    """Linear layer whose weight stays int8 (+ one scale per row) on the device.

    The weight is rebuilt (``data * scale``) for the duration of one call only,
    so the 24 blocks of umt5-xxl cost 4 GB of VRAM instead of 8.
    """

    def __init__(self, data: torch.Tensor, scale: torch.Tensor):
        super().__init__()
        self.register_buffer("data", data, persistent=False)
        self.register_buffer("scale", scale, persistent=False)

    def weight_as(self, dtype) -> torch.Tensor:
        # product in float32, then one rounding to the working dtype
        return (self.data.float() * self.scale.float()).to(dtype)

    def forward(self, x):
        return F.linear(x, self.weight_as(x.dtype))


class RowLookup(nn.Module):
    """Embedding table kept in its file dtype; rows are cast when read."""

    def __init__(self, weight: torch.Tensor, out_dtype):
        super().__init__()
        self.register_buffer("weight", weight, persistent=False)
        self.out_dtype = out_dtype

    def forward(self, ids):
        return F.embedding(ids, self.weight).to(self.out_dtype)


def build_t5(path: str, device, guard=None):
    """umt5-xxl encoder from a quanto-int8 or a plain bf16 safetensors file.

    Returns ``(model, dtype)``; computation runs in bf16 on CUDA, float32 on CPU.
    """
    from .vendor.wan21.modules import t5 as t5_mod

    device = torch.device(device)
    dtype = torch.bfloat16 if device.type == "cuda" else torch.float32
    st = SafetensorsFile(path)
    quant = st.meta_json("quantization_map") or {}
    preflight(path, device, guard, "text encoder", factor=1.0 if (quant or device.type == "cuda") else 1.4)
    model = t5_mod.umt5_xxl(encoder_only=True, return_tokenizer=False, dtype=dtype, device="meta")

    on_tensor = (lambda e: guard.check("loading text encoder")) if guard is not None else None
    wanted = [n for n in st.keys() if not n.endswith((".input_scale", ".output_scale"))]
    pending: dict[str, dict] = {}

    def dtype_fn(e):
        if e.name == "token_embedding.weight" or not e.dtype.is_floating_point:
            return None  # keep the 2 GB table and the int8 data as stored
        return dtype

    for name, tensor in st.iter_tensors(device=device, names=wanted, dtype_fn=dtype_fn, on_tensor=on_tensor):
        if name == "token_embedding.weight":
            model.token_embedding = RowLookup(tensor, dtype)
        elif name.endswith((".weight._data", ".weight._scale")):
            mod_name, part = name.rsplit(".weight.", 1)
            if mod_name not in quant:
                raise ValueError(f"{name}: quantized tensor without an entry in the quantization map")
            slot = pending.setdefault(mod_name, {})
            slot[part] = tensor
            if len(slot) == 2:
                _install_quantized(model, mod_name, pending.pop(mod_name), dtype)
        else:
            assign_tensor(model, name, tensor)
    if pending:
        raise RuntimeError(f"text encoder: incomplete quantized layers, e.g. {list(pending)[:3]}")
    return _finish(model, "text encoder"), dtype


def _install_quantized(model, mod_name: str, parts: dict, dtype) -> None:
    parent, leaf = _resolve(model, mod_name)
    target = getattr(parent, leaf)
    data, scale = parts["_data"], parts["_scale"]
    if tuple(data.shape) != tuple(target.weight.shape):
        raise ValueError(f"{mod_name}: file has {tuple(data.shape)}, model expects {tuple(target.weight.shape)}")
    if isinstance(target, nn.Linear):
        if target.bias is not None:
            raise ValueError(f"{mod_name}: quantized layers with a bias are not supported")
        setattr(parent, leaf, Int8Linear(data, scale))
    elif isinstance(target, nn.Embedding):  # tiny tables: rebuild once
        target._parameters["weight"] = nn.Parameter((data.float() * scale.float()).to(dtype), requires_grad=False)
    else:
        raise TypeError(f"{mod_name}: unsupported quantized layer type {type(target).__name__}")


def load_tokenizer(tokenizer_dir: str, text_len: int = 512):
    from .vendor.wan21.modules.tokenizers import HuggingfaceTokenizer

    return HuggingfaceTokenizer(name=tokenizer_dir, seq_len=text_len, clean="whitespace")


@torch.no_grad()
def encode_texts(model, tokenizer, texts: list, device, guard=None) -> list:
    """One prompt at a time; returns float tensors [tokens, 4096] on CPU."""
    out = []
    for text in texts:
        if guard is not None:
            guard.check("text encoding")
        ids, mask = tokenizer([text], return_mask=True, add_special_tokens=True)
        ids, mask = ids.to(device), mask.to(device)
        n = int(mask.gt(0).sum())
        context = model(ids, mask)
        out.append(context[0, :n].to("cpu"))
    return out


# ------------------------------------------------- header-only validation
def check_headers(weights, roles: list) -> list:
    """Compare tensor names and shapes of the weight files with the networks,
    reading only the file headers (no weight data, no GPU needed).

    Returns a list of ``(role, ok, message)``.
    """
    from .vendor.wan21.modules import clip as clip_mod
    from .vendor.wan21.modules import t5 as t5_mod
    from .vendor.wan21.modules import vae as vae_mod
    from .vendor.wan21.modules.model import WanModel
    from .vendor.wan21.modules.vace_model import VaceWanModel

    def expected(net, prefix=""):
        named = list(net.named_parameters()) + list(net.named_buffers())
        return {n: tuple(t.shape) for n, t in named if n.startswith(prefix)}

    def compare(exp: dict, got: dict) -> str | None:
        missing = sorted(set(exp) - set(got))
        extra = sorted(set(got) - set(exp))
        wrong = sorted(n for n in set(exp) & set(got) if exp[n] != got[n])
        if missing or extra or wrong:
            return (f"{len(missing)} missing (e.g. {missing[:2]}), {len(extra)} unexpected "
                    f"(e.g. {extra[:2]}), {len(wrong)} with another shape (e.g. {wrong[:2]})")
        return None

    results = []
    for role in roles:
        try:
            st = SafetensorsFile(weights.path(role))
            got = {n: e.shape for n, e in st.entries.items()}
            with torch.device("meta"):
                if role in ("t2v", "inp"):
                    exp = expected(WanModel(**dit_config(st)))
                elif role == "vace_module":
                    base = SafetensorsFile(weights.path("t2v"))
                    mcfg = st.meta_json("config") or {}
                    cfg = dict(dit_config(base), model_type="vace", vace_layers=mcfg.get("vace_layers"),
                               vace_in_dim=mcfg.get("vace_in_dim", 96))
                    exp = expected(VaceWanModel(**cfg))
                    got.update({n: e.shape for n, e in base.entries.items()})
                elif role == "vae":
                    exp = expected(vae_mod.WanVAE_(dim=96, z_dim=16, dim_mult=[1, 2, 4, 4], num_res_blocks=2,
                                                   attn_scales=[], temperal_downsample=[False, True, True], dropout=0.0))
                elif role == "clip":
                    net = clip_mod.clip_xlm_roberta_vit_h_14(pretrained=False, return_tokenizer=False,
                                                             dtype=torch.float32, device="meta")
                    exp = expected(net, "visual.")
                    got = {n: s for n, s in got.items() if n.startswith("visual.")}
                elif role == "t5":
                    exp = expected(t5_mod.umt5_xxl(encoder_only=True, return_tokenizer=False,
                                                   dtype=torch.float32, device="meta"))
                    plain = {}
                    for n, s in got.items():
                        if n.endswith((".input_scale", ".output_scale", ".weight._scale")):
                            continue
                        plain[n[: -len("._data")] if n.endswith(".weight._data") else n] = s
                    got = plain
                else:
                    raise ValueError(role)
            problem = compare(exp, got)
            size = os.path.getsize(st.path) / MB
            results.append((role, problem is None,
                            problem or f"{os.path.basename(st.path)}: {len(st.entries)} tensors, {size:.0f} MB, names and shapes match"))
        except Exception as e:  # report every file, do not stop at the first problem
            results.append((role, False, f"{type(e).__name__}: {e}"))
    return results
