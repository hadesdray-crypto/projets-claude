"""Locate the weight files that Wan2GP already downloaded.

The file names are the ones Wan2GP 19.21 uses in its ``ckpts`` folder. Files
are searched by name inside ``--weights-dir`` (sub-folders included), so the
folder layout does not matter.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

CANDIDATES = {
    "t2v": [
        "wan2.1_text2video_1.3B_mbf16.safetensors",
        "wan2.1_text2video_1.3B_bf16.safetensors",
    ],
    "inp": ["wan2.1_Fun_InP_1.3B_bf16.safetensors"],
    "vace_module": ["wan2.1_Vace_1_3B_module.safetensors"],
    "vae": ["Wan2.1_VAE.safetensors"],
    "t5": [
        "models_t5_umt5-xxl-enc-quanto_int8.safetensors",
        "models_t5_umt5-xxl-enc-bf16.safetensors",
    ],
    "clip": ["models_clip_open-clip-xlm-roberta-large-vit-huge-14-bf16.safetensors"],
}
TOKENIZER_MARKER = "spiece.model"  # only the umt5 tokenizer folder has it
MAX_DEPTH = 4


class MissingWeights(FileNotFoundError):
    pass


@dataclass
class Weights:
    root: str
    _index: dict | None = None

    def _scan(self) -> dict:
        if self._index is None:
            if not os.path.isdir(self.root):
                raise MissingWeights(f"weights folder not found: {self.root}")
            index: dict[str, str] = {}
            base_depth = self.root.rstrip(os.sep).count(os.sep)
            for folder, dirs, files in os.walk(self.root):
                if folder.count(os.sep) - base_depth >= MAX_DEPTH:
                    dirs[:] = []
                for name in files:
                    index.setdefault(name, os.path.join(folder, name))
            self._index = index
        return self._index

    def find(self, role: str) -> str | None:
        index = self._scan()
        for name in CANDIDATES[role]:
            if name in index:
                return index[name]
        return None

    def path(self, role: str) -> str:
        p = self.find(role)
        if p is None:
            raise MissingWeights(
                f"no file for '{role}' in {self.root} (expected one of: "
                + ", ".join(CANDIDATES[role])
                + ")"
            )
        return p

    def tokenizer_dir(self) -> str:
        index = self._scan()
        if TOKENIZER_MARKER not in index:
            raise MissingWeights(
                f"umt5 tokenizer files (tokenizer.json, {TOKENIZER_MARKER}...) not found in {self.root}"
            )
        return os.path.dirname(index[TOKENIZER_MARKER])


def roles_for(mode: str, have_image: bool = True) -> list[str]:
    """Weight roles needed by a generation mode (text encoder excluded)."""
    if mode == "t2v":
        return ["t2v", "vae"]
    if mode == "inp":
        return (["inp", "clip", "vae"]) + ([] if have_image else ["t2v"])
    if mode == "vace":
        return ["t2v", "vace_module", "vae"]
    raise ValueError(f"unknown mode: {mode}")
