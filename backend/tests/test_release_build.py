from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest

from scripts import release_build as builder
from scripts.release_source import Rejected


MAIN = "1" * 40
COMMUNITY = "2" * 40
ID = "3" * 64
TAG = "game-hall-candidate:" + ID


@pytest.fixture
def host(tmp_path, monkeypatch):
    monkeypatch.setattr(builder, "ROOT", tmp_path)
    monkeypatch.setenv("GITHUB_TOKEN", "test-only-secret")
    monkeypatch.setenv("DOCKER_HOST", "tcp://remote")
    (tmp_path / ".env").write_text("ENABLE_DOUZERO_AI=0\nMYSQL_PASSWORD=test-only-secret\n")
    for filename in ("Dockerfile", ".dockerignore"):
        (tmp_path / filename).write_text(filename)
    state = SimpleNamespace(
        calls=[], check={"plugins": ["plugin-one"], "migration": "m1"},
        image={"Id": "sha256:" + ID, "Os": "linux", "Architecture": "amd64", "Config": {
            "Labels": {"org.opencontainers.image.revision": MAIN, "net.game-hall.community": COMMUNITY,
                       "org.opencontainers.image.source": builder.SOURCE},
            "Env": ["ENABLE_PIKAFISH_AI=1", "ENABLE_KATAGO_AI=1", "ENABLE_DOUZERO_AI=0"]}},
        available=builder.MIN_FREE + 1,
    )

    def checkout(repo, revision, destination, cache, env):
        state.calls.append((repo, revision))
        destination.mkdir()
        if repo == builder.MAIN:
            state.context = destination
            for filename in ("Dockerfile", ".dockerignore"):
                (destination / filename).write_text(filename)

    def command(*args, **options):
        state.calls.append(args)
        assert args[0] == "docker"
        assert "test-only-secret" not in repr((args, options))
        assert "DOCKER_HOST" not in options.get("env", {})
        if args[1] == "info":
            return str(tmp_path)
        if args[1] == "buildx":
            assert options["timeout"] == 3600
            assert options["cwd"] == state.context and not (state.context / ".env").exists()
        if args[1:3] == ("image", "inspect"):
            return json.dumps(state.image)
        if args[1] == "run":
            assert Path(options["stdin"].name) == builder.CHECK
            return json.dumps(state.check)

    monkeypatch.setattr(builder, "_checkout", checkout)
    monkeypatch.setattr(builder, "_run", command)
    monkeypatch.setattr(builder.shutil, "disk_usage", lambda path: SimpleNamespace(free=state.available))
    return state


def test_build_pins_checkouts_image_and_probe(host):
    assert builder.build(MAIN, COMMUNITY, 7) == dict(
        main=MAIN, community=COMMUNITY, number=7, image=TAG, **host.check)
    assert host.calls[1:3] == [(builder.MAIN, MAIN), (builder.COMMUNITY, COMMUNITY)]
    build, _, run, tag, inspect, cleanup = host.calls[3:]
    assert "--build-arg=COMMUNITY_APT_MIRROR=" in build
    assert "--build-arg=ENABLE_DOUZERO_AI=0" in build and "--build-arg=ENABLE_KATAGO_AI=1" in build
    assert "--build-arg=MAIN_REVISION=" + MAIN in build and "--build-arg=COMMUNITY_REVISION=" + COMMUNITY in build
    assert not {"--push", "--pull", "--no-cache"}.intersection(build)
    assert {"--pull=never", "--network=none", "--read-only", "--user=10001:10001", "sha256:" + ID} <= set(run)
    assert tag == ("docker", "image", "tag", "sha256:" + ID, TAG)
    assert inspect[-1] == TAG and cleanup == ("docker", "image", "rm", build[-2])
    assert not host.context.exists()


def test_build_reuses_explicit_compose_mirror_without_credentials(host):
    mirror = "https://mirror.example.org/debian"
    with (builder.ROOT / ".env").open("a") as stream:
        stream.write(f"COMMUNITY_APT_MIRROR={mirror}\n")
    builder.build(MAIN, COMMUNITY, 7)
    assert f"--build-arg=COMMUNITY_APT_MIRROR={mirror}" in host.calls[3]
    (builder.ROOT / ".env").write_text("COMMUNITY_APT_MIRROR=https://test-only-secret@mirror.example.org\n")
    with pytest.raises(Rejected, match="invalid community mirror"):
        builder.build(MAIN, COMMUNITY, 8)


@pytest.mark.parametrize("problem", ["invalid_sha", "full", "recipe", "ai", "probe", "label", "id"])
def test_failed_build_never_returns_a_candidate(host, problem, monkeypatch):
    if problem == "full":
        host.available = builder.MIN_FREE - 1
    elif problem == "recipe":
        (builder.ROOT / "Dockerfile").write_text("changed")
    elif problem == "ai":
        host.image["Config"]["Env"] = []
    elif problem == "probe":
        host.check["plugins"] = []
    elif problem == "label":
        host.image["Config"]["Labels"]["net.game-hall.community"] = MAIN
    elif problem == "id":
        inspect = builder._inspect
        monkeypatch.setattr(builder, "_inspect", lambda image:
                            dict(host.image, Id="sha256:" + "e" * 64) if image == TAG else inspect(image))
    with pytest.raises(Rejected):
        builder.build("--help" if problem == "invalid_sha" else MAIN, COMMUNITY, 7)
    if problem in {"invalid_sha", "full", "recipe"}:
        assert not any(command[:2] == ("docker", "buildx") for command in host.calls)
    else:
        assert host.calls[-1][:3] == ("docker", "image", "rm")
    assert not hasattr(host, "context") or not host.context.exists()


def test_checkout_uses_local_objects_without_changing_cached_tree(tmp_path, monkeypatch):
    remote, cache, out = (tmp_path / name for name in ("remote", "live", "context"))
    env = dict(builder.ENV, HOME=str(tmp_path))

    def git(*args):
        return subprocess.check_output(["git", *args], cwd=tmp_path, env=env, text=True).strip()

    git("init", "--quiet", "--template=", remote)
    for value in ("old", "new"):
        (remote / "source").write_text(value)
        git("-C", remote, "add", "source")
        git("-C", remote, "-c", "user.name=test", "-c", "user.email=test@example.org",
            "commit", "--quiet", "-m", value)
        if value == "old":
            git("clone", "--quiet", "--template=", remote, cache)
    revision = git("-C", remote, "rev-parse", "HEAD")
    (cache / "source").write_text("local edit")
    (cache / ".env").write_text("private")
    original = builder._run

    def local_repository(*args, **kwargs):
        if "fetch" in args:
            assert args[-2:] == ("https://github.com/touourin/game-hall.git", revision)
            assert kwargs["env"]["GIT_ALLOW_PROTOCOL"] == "https"
            kwargs["env"] = dict(kwargs["env"], GIT_ALLOW_PROTOCOL="file")
            args = (*args[:-2], remote.as_uri(), revision)
        return original(*args, **kwargs)

    monkeypatch.setattr(builder, "_run", local_repository)
    previous = os.umask(0o077)
    try:
        builder._checkout(builder.MAIN, revision, out, cache, env)
    finally:
        os.umask(previous)
    assert [item.name for item in out.iterdir()] == ["source"]
    assert (out / "source").stat().st_mode & 0o777 == 0o644
    assert out.stat().st_mode & 0o777 == 0o755
    assert (out / "source").read_text() == "new" and (cache / "source").read_text() == "local edit"
    assert git("-C", cache, "rev-parse", "HEAD") != revision


def test_stalled_image_probe_cleans_only_its_own_container(monkeypatch):
    commands = []

    def run(*args, **kwargs):
        commands.append(args)
        if args[1] == "run":
            raise subprocess.TimeoutExpired("docker", 120)

    monkeypatch.setattr(builder, "_run", run)
    with pytest.raises(subprocess.TimeoutExpired):
        builder._check("sha256:" + ID, "ephemeral-check", builder.ENV)
    assert commands[-1] == ("docker", "rm", "--force", "--volumes", "ephemeral-check")
