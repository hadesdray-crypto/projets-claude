"""On-disk cache of prompt embeddings.

One small ``.safetensors`` file per (prompt, text encoder file, text length).
When every prompt of a run is already in the cache, the 6 GB text encoder is
not loaded at all.
"""

from __future__ import annotations

import hashlib
import json
import os

import torch

FORMAT = 1


class EmbedCache:
    def __init__(self, folder: str | None, encoder_id: str, text_len: int = 512):
        self.folder = folder
        self.encoder_id = encoder_id
        self.text_len = text_len
        if folder:
            os.makedirs(folder, exist_ok=True)

    @staticmethod
    def encoder_identity(path: str) -> str:
        """Name and size are enough to tell two encoder files apart."""
        return f"{os.path.basename(path)}:{os.path.getsize(path)}"

    def _file(self, prompt: str) -> str:
        key = json.dumps([FORMAT, self.encoder_id, self.text_len, prompt], ensure_ascii=False)
        return os.path.join(self.folder, hashlib.sha256(key.encode("utf-8")).hexdigest()[:32] + ".safetensors")

    def get(self, prompt: str) -> torch.Tensor | None:
        if not self.folder:
            return None
        path = self._file(prompt)
        if not os.path.isfile(path):
            return None
        from safetensors.torch import load_file

        try:
            return load_file(path)["context"]
        except Exception:
            return None  # unreadable entry: encode again

    def put(self, prompt: str, context: torch.Tensor) -> None:
        if not self.folder:
            return
        from safetensors.torch import save_file

        path = self._file(prompt)
        tmp = path + ".tmp"
        save_file({"context": context.detach().to("cpu").contiguous()}, tmp)
        os.replace(tmp, path)
