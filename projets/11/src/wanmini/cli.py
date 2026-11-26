"""Command line of wanmini.

    python -m wanmini check  --weights-dir D
    python -m wanmini encode --weights-dir D --scenario scenario.txt
    python -m wanmini t2v    --weights-dir D --prompt "..." --out a.mp4
    python -m wanmini inp    --weights-dir D --prompt "..." --image start.png --out b.mp4
    python -m wanmini vace   --weights-dir D --prompt "..." [--image start.png | --continue-from a.mp4] --out c.mp4
    python -m wanmini chain  --weights-dir D --scenario scenario.txt --mode vace --out long.mp4

Exit codes: 0 success, 2 bad arguments or missing files, 3 stopped by the
memory guard (available RAM below the floor).
"""

from __future__ import annotations

import argparse
import os
import sys
import warnings

EXIT_OK, EXIT_USAGE, EXIT_MEMORY = 0, 2, 3


def _common(p: argparse.ArgumentParser, generation: bool = True) -> None:
    p.add_argument("--weights-dir", default=os.environ.get("WANMINI_WEIGHTS"),
                   help="folder holding the Wan2GP weight files (its 'ckpts' folder); or set WANMINI_WEIGHTS")
    p.add_argument("--device", default="auto", help="auto, cuda or cpu (default: auto)")
    p.add_argument("--ram-floor-mb", type=float, default=800,
                   help="clean stop when available RAM goes below this (default: 800)")
    p.add_argument("--hard-floor-mb", type=float, default=None,
                   help="emergency exit of the process below this (default: half of the floor; 0 disables)")
    p.add_argument("--cache-dir", default="wanmini_cache", help="prompt embedding cache folder")
    p.add_argument("--no-cache", action="store_true", help="do not read or write the embedding cache")
    p.add_argument("--report", default=None, help="write the RAM/VRAM report to this JSON file")
    if generation:
        p.add_argument("--width", type=int, default=640)
        p.add_argument("--height", type=int, default=352)
        p.add_argument("--frames", type=int, default=81, help="frames per segment, 4n+1 (default: 81 = 5 s)")
        p.add_argument("--steps", type=int, default=30)
        p.add_argument("--guide", type=float, default=5.0)
        p.add_argument("--shift", type=float, default=None, help="flow shift (default: 5 for t2v/vace, 7 for inp)")
        p.add_argument("--seed", type=int, default=0)
        p.add_argument("--negative", default=None, help="negative prompt (default: the Wan 2.1 one)")


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="wanmini", description="Minimal Wan 2.1 1.3B runner for low-RAM PCs")
    sub = ap.add_subparsers(dest="command", required=True)

    p = sub.add_parser("check", help="find the weight files and validate them (no GPU needed)")
    _common(p, generation=False)

    p = sub.add_parser("encode", help="encode prompts into the cache, then free the text encoder")
    _common(p, generation=False)
    p.add_argument("--prompt", action="append", default=[], help="prompt to encode (repeatable)")
    p.add_argument("--scenario", default=None, help="scenario file: one prompt per line")
    p.add_argument("--negative", default=None)

    p = sub.add_parser("t2v", help="text to video (Wan 2.1 T2V 1.3B)")
    _common(p)
    p.add_argument("--prompt", required=True)
    p.add_argument("--out", required=True)

    p = sub.add_parser("inp", help="start image then continuation (Fun InP 1.3B)")
    _common(p)
    p.add_argument("--prompt", required=True)
    p.add_argument("--image", required=True, help="start image")
    p.add_argument("--out", required=True)

    p = sub.add_parser("vace", help="VACE 1.3B: from text, from a start image, or continuing a video")
    _common(p)
    p.add_argument("--prompt", required=True)
    p.add_argument("--image", default=None, help="start image (optional)")
    p.add_argument("--continue-from", default=None, help="video whose last frames are continued")
    p.add_argument("--overlap", type=int, default=9, help="frames taken from --continue-from, 4n+1 (default: 9)")
    p.add_argument("--out", required=True)

    p = sub.add_parser("chain", help="long video: one scenario line per segment")
    _common(p)
    p.add_argument("--scenario", required=True, help="text file, one prompt per line")
    p.add_argument("--mode", choices=["inp", "vace"], default="vace")
    p.add_argument("--image", default=None, help="start image (optional)")
    p.add_argument("--overlap", type=int, default=9, help="vace mode: shared frames, 4n+1 (default: 9)")
    p.add_argument("--fade", type=int, default=None, help="cross-faded frames, 0..overlap (default: overlap in vace mode)")
    p.add_argument("--color-strength", type=float, default=1.0, help="colour correction between segments, 0..1")
    p.add_argument("--work-dir", default=None, help="folder for the segments (default: <out>_segments)")
    p.add_argument("--out", required=True)
    return ap


def _fail(msg: str) -> int:
    print(f"error: {msg}", file=sys.stderr)
    return EXIT_USAGE


def _device(name: str):
    import torch

    if name == "auto":
        name = "cuda" if torch.cuda.is_available() else "cpu"
    if name.startswith("cuda") and not torch.cuda.is_available():
        raise RuntimeError("CUDA is not available in this Python environment")
    return torch.device(name)


def _gen_config(args):
    from .pipeline import DEFAULT_NEGATIVE, GenConfig

    return GenConfig(width=args.width, height=args.height, frames=args.frames, steps=args.steps, guide=args.guide,
                     shift=args.shift, seed=args.seed,
                     negative=args.negative if args.negative is not None else DEFAULT_NEGATIVE)


def cmd_check(args, weights, device, guard) -> int:
    import torch

    from . import models, video

    s = guard.sample()
    print(f"device            : {device}")
    print(f"available RAM     : {s.ram_available_mb:.0f} MB (floor: {guard.floor_mb:.0f} MB)")
    if device.type == "cuda":
        free, total = torch.cuda.mem_get_info(device)
        print(f"VRAM              : {free / 2**20:.0f} MB free of {total / 2**20:.0f} MB ({torch.cuda.get_device_name(device)})")
    try:
        print(f"ffmpeg            : {video.ffmpeg_exe()}")
    except RuntimeError as e:
        print(f"ffmpeg            : NOT FOUND ({e})")
    try:
        print(f"tokenizer folder  : {weights.tokenizer_dir()}")
        tokenizer_ok = True
    except FileNotFoundError as e:
        print(f"tokenizer folder  : NOT FOUND ({e})")
        tokenizer_ok = False
    results = models.check_headers(weights, ["t5", "vae", "t2v", "inp", "vace_module", "clip"])
    ok = {role: good for role, good, _ in results}
    for role, good, message in results:
        print(f"{role:<18}: {'OK ' if good else 'PROBLEM'} {message}")
    base = ok["t5"] and ok["vae"] and tokenizer_ok
    print("modes usable      : "
          + ", ".join(m for m, usable in [("t2v", base and ok["t2v"]),
                                           ("inp", base and ok["inp"] and ok["clip"]),
                                           ("vace", base and ok["t2v"] and ok["vace_module"])] if usable)
          or "none")
    return EXIT_OK if base else EXIT_USAGE


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    warnings.filterwarnings("ignore", category=FutureWarning)  # torch.cuda.amp notices of the reference code
    warnings.filterwarnings("ignore", message=".*Padding mask is disabled.*")
    warnings.filterwarnings("ignore", message=".*Disabling autocast.*")  # CPU runs of the reference code
    if not args.weights_dir:
        return _fail("--weights-dir is required (or set the WANMINI_WEIGHTS environment variable)")

    from . import video
    from .chain import ChainConfig, read_scenario, run_chain
    from .memguard import MemGuard, MemoryGuardStop
    from .pipeline import DEFAULT_NEGATIVE, Pipeline, RealBackend
    from .weights import MissingWeights, Weights

    try:
        device = _device(args.device)
    except RuntimeError as e:
        return _fail(str(e))
    weights = Weights(args.weights_dir)
    guard = MemGuard(floor_mb=args.ram_floor_mb, hard_floor_mb=args.hard_floor_mb).start()
    code = EXIT_OK
    try:
        if args.command == "check":
            return cmd_check(args, weights, device, guard)

        pipe = Pipeline(RealBackend(weights, device, guard), device, guard,
                        cache_dir=None if args.no_cache else args.cache_dir)
        if args.command == "encode":
            prompts = list(args.prompt) + (read_scenario(args.scenario) if args.scenario else [])
            if not prompts:
                return _fail("give --prompt and/or --scenario")
            pipe.prepare_prompts(prompts + [args.negative if args.negative is not None else DEFAULT_NEGATIVE])
            print(f"{len(prompts)} prompt(s) + the negative prompt are in the cache: {args.cache_dir}")
        elif args.command == "chain":
            gen = _gen_config(args)
            image = video.load_image(args.image, gen.width, gen.height) if args.image else None
            work = args.work_dir or (os.path.splitext(args.out)[0] + "_segments")
            summary = run_chain(pipe, read_scenario(args.scenario), gen,
                                ChainConfig(mode=args.mode, overlap=args.overlap, fade=args.fade,
                                            color_strength=args.color_strength),
                                work, args.out, image=image)
            if summary["stopped"]:
                code = EXIT_MEMORY
        else:
            gen = _gen_config(args)
            if args.command == "t2v":
                frames = pipe.t2v(args.prompt, gen)
            elif args.command == "inp":
                frames = pipe.inp(args.prompt, video.load_image(args.image, gen.width, gen.height), gen)
            else:
                known = None
                if args.continue_from:
                    if (args.overlap - 1) % 4 or args.overlap < 1:
                        return _fail("--overlap must be 4n+1")
                    known = video.fit_frames(video.read_video(args.continue_from)[-args.overlap:], gen.width, gen.height)
                elif args.image:
                    known = video.load_image(args.image, gen.width, gen.height)[None]
                frames = pipe.vace(args.prompt, known, gen)
            pipe.unload_models()
            video.write_video(frames, args.out)
            print(f"written: {args.out} ({len(frames)} frames, {len(frames) / video.FPS:.1f} s)")
    except MemoryGuardStop as stop:
        print(f"STOPPED by the memory guard: {stop}", file=sys.stderr)
        code = EXIT_MEMORY
    except (MissingWeights, ValueError) as e:
        code = _fail(str(e))
    finally:
        guard.stop()
        if args.report:
            guard.write_report(args.report)
        t = guard.report()["total"]
        print(f"[memguard] whole run: min available RAM {t['ram_available_min_mb']} MB | peak process RAM "
              f"{t['process_rss_peak_mb']} MB | peak VRAM {t['vram_allocated_peak_mb']} MB")
    return code
