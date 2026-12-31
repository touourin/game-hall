"""Build an immutable local candidate without touching either live checkout."""
from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from scripts.ingress import read_dotenv
from scripts.release_source import COMMUNITY, IMAGE, MAIN, require, sha, validate

ROOT = Path("/opt/game-hall")
CHECK = Path(__file__).with_name("release_check.py")
SOURCE = "https://github.com/" + MAIN
AI = ("ENABLE_PIKAFISH_AI", "ENABLE_KATAGO_AI", "ENABLE_DOUZERO_AI")
MIN_FREE = 6 * 1024**3
ENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/nonexistent"}


def _run(*args, env=ENV, cwd=None, timeout=20, stdin=None, capture=False):
    # Never inherit registry credentials, SSH agents, Compose variables or tokens.
    with subprocess.Popen(
        # The outer staging directory is private. COPY must leave application
        # files readable by UID 10001 even when systemd sets UMask=0077.
        args, env=env, cwd=cwd, start_new_session=True, text=True, umask=0o022,
        stdin=stdin or subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
    ) as proc:
        try:
            output, _ = proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL)
            raise
        if proc.returncode:
            raise subprocess.CalledProcessError(proc.returncode, args)
        return output.strip() if capture else None


def _checkout(repo, commit, destination, cache, env):
    require(repo in (MAIN, COMMUNITY), "unknown source")
    sha(commit)
    require(not destination.is_symlink(), "untrusted checkout path")
    destination.mkdir(exist_ok=True)
    require(not any(destination.iterdir()), "checkout path is occupied")
    destination.chmod(0o755)
    git_env = dict(env, GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL="/dev/null",
                   GIT_TERMINAL_PROMPT="0", GIT_ALLOW_PROTOCOL="https")

    def git(*args, **kwargs):
        return _run("git", *args, cwd=destination, env=git_env, **kwargs)

    git("init", "--quiet", "--template=")
    if (cache / ".git").exists():
        # Borrow existing objects for delta negotiation, never write a ref to the live repo.
        directory = git("-C", cache, "rev-parse", "--absolute-git-dir", capture=True)
        base = git("-C", cache, "rev-parse", "HEAD", capture=True)
        git_env["GIT_ALTERNATE_OBJECT_DIRECTORIES"] = str(Path(directory) / "objects")
        git("update-ref", "refs/heads/base", sha(base))
    git("-c", "fetch.fsckObjects=true", "-c", "http.followRedirects=false",
        "fetch", "--no-tags", "--no-recurse-submodules", "--depth=1",
        f"https://github.com/{repo}.git", commit, timeout=900)
    require(git("rev-parse", "FETCH_HEAD", capture=True) == commit, "unexpected fetch")
    git("checkout", "--detach", "--no-recurse-submodules", commit, timeout=120)
    shutil.rmtree(destination / ".git")


def _inspect(image):
    return json.loads(_run("docker", "image", "inspect", "--format", "{{json .}}", image, capture=True))


def _verify_metadata(record, info):
    labels = info["Config"]["Labels"] or {}
    require(info["Id"] == "sha256:" + record["image"].split(":")[1]
            and info["Os"] == "linux" and info["Architecture"] == "amd64"
            and labels.get("org.opencontainers.image.revision") == record["main"]
            and labels.get("net.game-hall.community") == record["community"]
            and labels.get("org.opencontainers.image.source") == SOURCE,
            "image metadata differs from trusted receipt")


def verify_image(record):
    validate(record)
    _verify_metadata(record, _inspect(record["image"]))


def _check(image_id, name, env):
    try:
        with CHECK.open() as script:
            result = _run(
                "docker", "run", "--rm", "--name", name, "--pull=never", "--network=none",
                "--user=10001:10001", "--cap-drop=ALL", "--security-opt=no-new-privileges",
                "--pids-limit=128", "--memory=2g", "--cpus=1", "--read-only", "--tmpfs=/tmp:size=64m",
                "--no-healthcheck", "--entrypoint=python", "--workdir=/app", "-i", image_id, "-", "--image",
                env=env, stdin=script, timeout=120, capture=True,
            )
        return json.loads(result)
    except subprocess.TimeoutExpired:
        _run("docker", "rm", "--force", "--volumes", name, env=env)
        raise


def build(main: str, community: str, number: int) -> dict:
    sha(main)
    sha(community)
    require(type(number) is int and number > 0, "invalid sequence")
    settings = read_dotenv(ROOT / ".env")
    flags = {key: settings.get(key) or "1" for key in AI}
    require(all(value in ("0", "1") for value in flags.values()), "invalid AI setting")
    # Compose passes an explicit empty argument. Omitting it invalidates the compiler cache.
    mirror = settings.get("COMMUNITY_APT_MIRROR") or ""
    require(not mirror or re.fullmatch(r"https?://[A-Za-z0-9.-]+(?::[0-9]+)?(?:/[A-Za-z0-9_./-]*)?", mirror),
            "invalid community mirror")
    disk = _run("docker", "info", "--format", "{{.DockerRootDir}}", capture=True)
    with TemporaryDirectory(prefix="game-hall-build-") as directory:
        env = dict(ENV, HOME=directory)
        context = Path(directory) / "src"
        submodule = "game-hall-community-games"
        require(min(shutil.disk_usage(path).free for path in (directory, disk)) >= MIN_FREE,
                "insufficient staging space")
        _checkout(MAIN, main, context, ROOT, env)
        require(not os.path.lexists(context / "Dockerfile.dockerignore"), "unexpected build override")
        for filename in ("Dockerfile", ".dockerignore"):
            file = context / filename
            require(not file.is_symlink() and file.read_bytes() == (ROOT / filename).read_bytes(),
                    "build policy changed, review required")
        _checkout(COMMUNITY, community, context / submodule, ROOT / submodule, env)
        require(shutil.disk_usage(disk).free >= MIN_FREE, "insufficient build space")
        name = "game-hall-check-" + uuid4().hex
        temporary = f"{IMAGE}:{name}"
        flags.update(MAIN_REVISION=main, COMMUNITY_REVISION=community, FRONTEND_BUILD_VALIDATION="0",
                     COMMUNITY_APT_MIRROR=mirror)
        _run("docker", "buildx", "build", "--load", "--platform=linux/amd64",
             "--resource=memory=3g", "--resource=cpu-quota=100000",
             "--label", "org.opencontainers.image.source=" + SOURCE,
             *(f"--build-arg={k}={v}" for k, v in flags.items()),
             "--tag", temporary, ".", cwd=context, timeout=3600, env=env)
        try:
            info = _inspect(temporary)
            image_id = info["Id"]
            require(re.fullmatch(r"sha256:[0-9a-f]{64}", image_id), "invalid image ID")
            require(all(f"{key}={flags[key]}" in info["Config"]["Env"] for key in AI),
                    "image AI setting mismatch")
            checks = _check(image_id, name, env)
            image = IMAGE + ":" + image_id.split(":")[1]
            record = dict(number=number, main=main, community=community, image=image,
                          migration=checks["migration"], plugins=checks["plugins"])
            validate(record)
            _verify_metadata(record, info)
            _run("docker", "image", "tag", image_id, image, env=env)
            verify_image(record)
            return record
        finally:
            _run("docker", "image", "rm", temporary, env=env)
