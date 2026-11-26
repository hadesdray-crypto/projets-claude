import pytest

from wanmini import cli
from wanmini.weights import CANDIDATES, MissingWeights, Weights, roles_for


def test_weights_are_found_by_name_in_sub_folders(tmp_path):
    (tmp_path / "ckpts" / "umt5-xxl").mkdir(parents=True)
    (tmp_path / "ckpts" / "umt5-xxl" / "spiece.model").write_bytes(b"x")
    (tmp_path / "ckpts" / "umt5-xxl" / CANDIDATES["t5"][0]).write_bytes(b"x")
    (tmp_path / "ckpts" / CANDIDATES["t2v"][1]).write_bytes(b"x")
    w = Weights(str(tmp_path))
    assert w.path("t5").endswith(CANDIDATES["t5"][0]) and w.path("t2v").endswith("_bf16.safetensors")
    assert w.tokenizer_dir().endswith("umt5-xxl") and w.find("inp") is None
    with pytest.raises(MissingWeights, match="wan2.1_Fun_InP_1.3B_bf16"):
        w.path("inp")


def test_newer_t2v_file_name_is_preferred(tmp_path):
    for name in CANDIDATES["t2v"]:
        (tmp_path / name).write_bytes(b"x")
    assert Weights(str(tmp_path)).path("t2v").endswith("_mbf16.safetensors")


def test_roles_per_mode():
    assert roles_for("t2v") == ["t2v", "vae"]
    assert "clip" in roles_for("inp") and "t2v" in roles_for("inp", have_image=False)
    assert roles_for("vace") == ["t2v", "vace_module", "vae"]


def test_parser_defaults_follow_the_target_machine():
    a = cli.build_parser().parse_args(["t2v", "--prompt", "x", "--out", "o.mp4"])
    assert (a.width, a.height, a.frames, a.steps, a.ram_floor_mb) == (640, 352, 81, 30, 800)
    c = cli.build_parser().parse_args(["chain", "--scenario", "s.txt", "--out", "o.mp4"])
    assert c.mode == "vace" and c.overlap == 9 and c.fade is None


def test_missing_weights_dir_is_a_usage_error(monkeypatch, capsys):
    monkeypatch.delenv("WANMINI_WEIGHTS", raising=False)
    assert cli.main(["t2v", "--prompt", "x", "--out", "o.mp4"]) == cli.EXIT_USAGE
    assert "--weights-dir" in capsys.readouterr().err


def test_missing_weight_file_is_reported_not_crashed(tmp_path, capsys):
    code = cli.main(["t2v", "--prompt", "x", "--out", str(tmp_path / "o.mp4"), "--weights-dir", str(tmp_path),
                     "--device", "cpu", "--no-cache"])
    assert code == cli.EXIT_USAGE and "models_t5_umt5-xxl" in capsys.readouterr().err


def test_check_on_an_empty_folder(tmp_path, capsys):
    assert cli.main(["check", "--weights-dir", str(tmp_path), "--device", "cpu"]) == cli.EXIT_USAGE
    out = capsys.readouterr().out
    assert "PROBLEM" in out and "ffmpeg" in out
