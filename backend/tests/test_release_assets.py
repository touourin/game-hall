from __future__ import annotations

import shutil
import subprocess

import pytest
from fastapi.testclient import TestClient

from backend.app import main
from scripts import preserve_release_assets as assets


def test_old_chunks_survive_two_releases_and_a_rollback(tmp_path, monkeypatch):
    directory = tmp_path / "retained"
    releases = {}
    for name in "ABC":
        dist = tmp_path / name
        source = dist / "assets"
        source.mkdir(parents=True)
        (dist / "index.html").write_text(f"<html>{name}</html>")
        (source / f"GameView-{name * 8}.js").write_text(f"export default '{name}'")
        (source / "deepwild-deadbeef12345678.html").write_text("<html>scene</html>")
        releases[name] = dist

    calls = []

    def create(command, **kwargs):
        calls.append(command)
        return "container-" + command[-1]

    def docker(command, **kwargs):
        calls.append(command)
        if command[1] == "cp":
            name = command[2].split(":")[0][-1]
            shutil.copytree(releases[name] / "assets", command[3], dirs_exist_ok=True)

    monkeypatch.setattr(subprocess, "check_output", create)
    monkeypatch.setattr(subprocess, "run", docker)
    mount = next(route for route in main.api.routes if getattr(route, "name", "") == "assets")
    client = TestClient(main.api)
    published = set()
    for name in "ABCB":
        assert assets.preserve(name, directory) == 2
        published.add(name)
        dist = releases[name]
        monkeypatch.setattr(main, "frontend_dist", dist)
        monkeypatch.setattr(mount, "app", main.FrontendAssets(dist / "assets", str(directory)))
        index = client.get("/games/gomoku")
        assert index.text == f"<html>{name}</html>"
        assert index.headers["cache-control"] == "no-cache"
        for tab in published:
            url = f"/assets/GameView-{tab * 8}.js"
            chunk = client.get(url)
            assert chunk.status_code == 200
            assert chunk.text == f"export default '{tab}'"
            assert "javascript" in chunk.headers["content-type"]
            assert "immutable" in chunk.headers["cache-control"]
            cached = client.get(url, headers={"If-None-Match": chunk.headers["etag"]})
            assert cached.status_code == 304
            assert "immutable" in cached.headers["cache-control"]
        assert client.get("/assets/deepwild-deadbeef12345678.html").text == "<html>scene</html>"

    assert [cmd[1] for cmd in calls] == ["create", "cp", "rm"] * 4
    assert [item.name for item in directory.iterdir()] == ["assets"]
    assert len(list((directory / "assets").iterdir())) == 4
    (directory / "assets" / "unversioned.js").write_text("old")
    for path in ("/assets/unversioned.js", "/assets/missing-ffffffff.js", "/unknown.css", "/avatars/gone.webp"):
        missing = client.get(path)
        assert missing.status_code == 404 and "<html>" not in missing.text


def test_asset_collision_or_invalid_input_never_overwrites_a_published_chunk(tmp_path):
    source, target = tmp_path / "input", tmp_path / "output"
    source.mkdir()
    target.mkdir()
    old = target / "chunk-Abcd1234.js"
    old.write_text("keep")
    with pytest.raises(ValueError, match="Missing"):
        assets.publish_assets(source, target)
    chunk = source / old.name
    chunk.write_text("other")
    with pytest.raises(ValueError, match="collision"):
        assets.publish_assets(source, target)
    chunk.unlink()
    chunk.symlink_to(old)
    with pytest.raises(ValueError, match="type"):
        assets.publish_assets(source, target)
    assert old.read_text() == "keep"


def test_extraction_failure_removes_stopped_container_and_staging(tmp_path, monkeypatch):
    commands = []

    def docker(command, **kwargs):
        commands.append(command)
        if command[1] == "cp":
            raise subprocess.CalledProcessError(1, command)

    monkeypatch.setattr(subprocess, "check_output", lambda *args, **kwargs: "stopped")
    monkeypatch.setattr(subprocess, "run", docker)
    with pytest.raises(subprocess.CalledProcessError):
        assets.preserve("image", tmp_path)
    assert commands[-1] == ["docker", "rm", "--volumes", "stopped"]
    assert list(tmp_path.iterdir()) == [tmp_path / "assets"]
