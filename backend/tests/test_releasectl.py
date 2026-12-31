from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import subprocess
import time
import zipfile
from datetime import datetime, timezone
from unittest.mock import Mock

import pytest

from scripts import release_check, release_pull, releasectl as ctl
from scripts.release_source import BUILD, COMMUNITY, FORCE, IMAGE, MAIN, ROOT, Github, Rejected, resolve


def version(number):
    return dict(number=number, main=f"{number:040x}", community="b" * 40,
                migration="20261219_22", plugins=["plugin-test"],
                image=f"{IMAGE}@sha256:{number:064x}")


def run(workflow, seconds=4):
    actor = {"id": 28, "login": "operator", "type": "User"}
    repository = {"id": 1318263237, "full_name": MAIN}
    return dict(id=71, head_sha=version(2)["main"], head_branch="main",
                path=f".github/workflows/{workflow}", status="completed",
                repository=repository, head_repository=repository, run_number=2,
                conclusion="success", run_attempt=1, actor=actor, triggering_actor=actor.copy(),
                event="push" if workflow == BUILD else "workflow_dispatch",
                created_at=datetime.fromtimestamp(time.time() - seconds, timezone.utc).isoformat())


@pytest.fixture
def api():
    api = Github("isolated")
    api.get = Mock()
    api.head = Mock(return_value=version(2)["main"])
    api.order = Mock(return_value="ahead")
    return api


def workflow_file(name):
    return {"content": base64.b64encode((ROOT / ".github/workflows" / name).read_bytes())}


@pytest.mark.parametrize("event", ["push", "workflow_dispatch"])
def test_merge_sources_fail_closed(api, event):
    env = dict(GITHUB_REPOSITORY=MAIN, GITHUB_REF="refs/heads/main", GITHUB_RUN_ATTEMPT="1",
               GITHUB_SHA=version(2)["main"], GITHUB_EVENT_NAME=event, COMMUNITY_SHA="b"*40,
               GITHUB_ACTOR="community[bot]", RELEASE_APP_LOGIN="community[bot]")
    api.head.side_effect = lambda repo: version(2)["main"] if repo == MAIN else "b"*40
    api.get.side_effect = lambda repo, path: [dict(
        merged_at="now", merge_commit_sha=path.split("/")[1],
        base={"ref": "main", "repo": {"full_name": repo}})]
    assert resolve(api, env) == (version(2)["main"], "b"*40)
    with pytest.raises(Rejected):
        resolve(api, dict(env, GITHUB_REF="refs/heads/other"))
    with pytest.raises(Rejected):
        resolve(api, dict(env, GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_ACTOR="writer"))
    with pytest.raises(Rejected):
        resolve(api, dict(env, GITHUB_EVENT_NAME="workflow_dispatch", COMMUNITY_SHA="c"*40))
    api.get.side_effect = None
    api.get.return_value = []
    with pytest.raises(Rejected):
        resolve(api, env)


@pytest.mark.parametrize("defect", [None, "fork", "branch", "untrusted_workflow", "hash", "invalid_image", "wrong_run"])
def test_validate_release(api, defect):
    response = run(BUILD)
    record = dict(version(2), checks="passed", source=MAIN, run=71)
    if defect == "fork":
        response["head_repository"] = dict(full_name="outsider/game-hall", id=3)
    if defect == "branch":
        response["head_branch"] = "dev"
    if defect == "invalid_image":
        record["image"] = IMAGE + ":cache"
    if defect == "wrong_run":
        record["run"] = 99
    blob = io.BytesIO()
    with zipfile.ZipFile(blob, "w") as archive:
        archive.writestr("release.json", json.dumps(record))
    data = blob.getvalue()
    receipt = {"id": 12, "expired": False, "workflow_run": {"id": 71},
               "digest": "sha256:" + hashlib.sha256(data).hexdigest()}
    api.get.side_effect = [
        workflow_file(FORCE if defect == "untrusted_workflow" else BUILD),
        {"artifacts": [receipt]}, data + b"x" if defect == "hash" else data,
    ]
    api.merged = Mock()
    if defect:
        with pytest.raises(Rejected):
            api.candidate(response, "")
    else:
        assert api.candidate(response, "") == version(2)
        assert api.merged.call_count == 2


@pytest.mark.parametrize("defect", [None, "unconfirmed", "permission", "revoked", "rerun", "bot", "stale",
                                    "actor", "expired", "lookup"])
def test_permissions(api, defect):
    request = run(FORCE, 125 if defect == "expired" else 2)
    if defect == "bot":
        request["actor"]["type"] = "Bot"
    if defect == "rerun":
        request["run_attempt"] = 2
    if defect == "actor":
        request["triggering_actor"]["id"] += 1
    if defect == "stale":
        api.head.return_value = "e"*40
    permission = dict(user={"id": 26 if defect == "revoked" else 28},
                      permission="read" if defect == "permission" else "write")
    jobs = {"jobs": [dict(name="Confirm disconnection", conclusion="success",
                          steps=[] if defect == "unconfirmed" else [dict(name="Confirmed", conclusion="success")])]}
    api.get.side_effect = [request, workflow_file(FORCE), jobs, OSError() if defect == "lookup" else permission]
    if defect:
        with pytest.raises((Rejected, OSError)):
            api.force(request, time.time())
    else:
        api.force(request, time.time())


@pytest.fixture
def manager(api, tmp_path, monkeypatch):
    (tmp_path / "requests").mkdir()
    (tmp_path / "managed").touch()
    ctl.store(tmp_path / "policy.json", dict(automatic=True, github=True, ssh=True))
    os.utime(tmp_path / "policy.json", (time.time()-60, time.time()-60))
    manager = ctl.Manager(api, state=tmp_path, config=tmp_path, root=tmp_path, lock=tmp_path/"lock")
    data = manager.ledger()
    data.update(current=version(1), ready=version(2), latest=version(2), ready_at=time.time()-20)
    ctl.store(manager.file, data)
    api.force = Mock()
    api.merged = Mock()
    api.runs = Mock(return_value=[run(FORCE)])
    monkeypatch.setattr(ctl, "execute", Mock(return_value="deployed"))
    monkeypatch.setattr(ctl, "verify_image", Mock())
    monkeypatch.setattr(ctl, "status", lambda: "idle")
    return manager


@pytest.mark.parametrize("mode", ["automatic", "ssh", "github"])
def test_force_and_automatic(manager, mode):
    if mode == "github":
        manager.poll_force()
        manager.poll_force()
    else:
        assert manager.switch(mode, issued=time.time()) == "deployed"
    ctl.execute.assert_called_once()
    assert ctl.execute.call_args.kwargs["force"] == (mode != "automatic")
    assert manager.ledger()["current"] == version(2)
    assert manager.ledger()["ready"] is None


@pytest.mark.parametrize("denied", ["busy", "later", "no_candidate", "disabled", "revoked", "dry", "reenabled"])
def test_request_cannot_be_inherited(manager, denied):
    data = manager.ledger()
    manager.api.force.side_effect = Rejected("denied") if denied == "revoked" else None
    if denied == "later":
        ctl.store(manager.file, dict(data, ready_at=time.time()))
    if denied == "no_candidate":
        ctl.store(manager.file, dict(data, ready=None))
    if denied == "disabled":
        ctl.store(manager.config / "policy.json", {})
    if denied == "reenabled":
        ctl.store(manager.config / "policy.json", dict(github=True))
    if denied == "busy":
        with ctl.exclusive(manager.lock):
            manager.poll_force()
    else:
        manager.poll_force(dry=denied == "dry")
    manager.api.force.side_effect = None
    ctl.store(manager.config / "policy.json", dict(github=True))
    os.utime(manager.config / "policy.json", (time.time()-60, time.time()-60))
    ctl.store(manager.file, data)
    manager.poll_force()
    ctl.execute.assert_not_called()


def test_withdrawn_commit_cannot_be_deployed(manager):
    manager.api.merged.side_effect = Rejected("no longer on main")
    assert manager.switch("ssh", issued=time.time()) == "unverified_source"
    ctl.execute.assert_not_called()


def test_ordering_and_replay(manager, monkeypatch):
    assert manager.switch("automatic", issued=time.time()) == "deployed"
    manager.api.runs.return_value = [{"id": 3}]
    manager.api.candidate = Mock(return_value=version(3))
    monkeypatch.setattr(ctl, "pull", Mock(return_value={"downloaded_layers": 1}))
    assert manager.fetch() == "ready"
    assert manager.fetch() == "unchanged"
    assert manager.switch("automatic", issued=time.time()) == "deployed"
    for record in [version(2), dict(version(3), number=8)]:
        assert not manager.allowed(manager.ledger(), record)
    for order in ["behind", "diverged"]:
        manager.api.order.return_value = order
        assert not manager.allowed(manager.ledger(), version(4))
    ctl.pull.assert_called_once()


@pytest.mark.parametrize("result", ["maintenance", "rolled_back", "rejected"])
def test_failed_version_quarantined(manager, result):
    ctl.execute.return_value = result
    assert manager.switch("ssh", issued=time.time()) == result
    assert manager.switch("automatic", issued=time.time()) in {"no_ready_version", "paused"}
    assert not manager.allowed(manager.ledger(), dict(version(2), number=3))
    assert manager.ledger()["current"] == version(1)
    ctl.execute.assert_called_once()


def test_crash_keeps_intent_and_blocks_further_requests(manager):
    ctl.execute.side_effect = RuntimeError("executor crashed")
    with pytest.raises(RuntimeError):
        manager.switch("automatic", issued=time.time())
    assert manager.ledger()["in_progress"]["number"] == 2
    assert manager.switch("ssh", issued=time.time()) == "paused"


def test_legacy_and_occupied(manager, monkeypatch):
    monkeypatch.setattr(subprocess, "check_output", Mock(side_effect=OSError))
    assert ctl.Manager.observe(manager)["current"] == version(1)
    for condition in ["unknown", "occupied"]:
        monkeypatch.setattr(ctl, "status", lambda: condition)
        assert manager.switch("automatic", issued=time.time()) == "waiting"
    ctl.execute.assert_not_called()


def test_offline_pull_preserves_current(manager, monkeypatch):
    manager.api.runs.return_value = [{"id": 123}]
    manager.api.candidate = Mock(return_value=version(3))
    monkeypatch.setattr(ctl, "pull", Mock(side_effect=TimeoutError))
    original = manager.ledger()
    manager.fetch()
    assert manager.ledger() == original
    assert ctl.read(manager.state / "fetch.json")["123"]["count"] == 1


def test_wrong_digest_never_ready(monkeypatch):
    monkeypatch.setattr(subprocess, "check_output", Mock(return_value=json.dumps({
        "RepoDigests": [version(1)["image"]], "Config": {"Labels": {}}
    })))
    with pytest.raises(Rejected):
        release_pull.verify_image(version(2))


def test_missing_community_tree_rejected(tmp_path):
    with pytest.raises(FileNotFoundError):
        release_check.plugins(tmp_path, image=False)
