from __future__ import annotations

import base64
import json
import os
import subprocess
import time
from datetime import datetime, timezone
from unittest.mock import Mock

import pytest

from scripts import release_check, releasectl as ctl
from scripts.release_source import BUILD, COMMUNITY, FORCE, IMAGE, MAIN, ROOT, Github, Rejected


def version(number):
    return dict(number=number, main=f"{number:040x}", community="b" * 40,
                migration="20261219_22", plugins=["plugin-test"],
                image=f"{IMAGE}:{number:064x}")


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
    api = Github()
    api.get = Mock()
    api.head = Mock(return_value=version(2)["main"])
    api.order = Mock(return_value="ahead")
    return api


def workflow_file(name):
    return {"type": "file", "encoding": "base64",
            "content": base64.b64encode((ROOT / ".github/workflows" / name).read_bytes())}


def event(force=False):
    return {"run_id": 71, "run_attempt": 1, "repository": MAIN, "actor": "operator",
            "sha": version(2)["main"], "issued": int(time.time()), "mode": "github" if force else "automatic"}


@pytest.mark.parametrize("repo", [MAIN, COMMUNITY])
@pytest.mark.parametrize("defect", [None, "fork", "branch", "file", "missing", "mismatch", "rerun", "actor",
                                    "failed", "wrong_run", "ambiguous"])
def test_validate_release(api, defect, repo):
    candidate = version(2)
    commit = candidate["main" if repo == MAIN else "community"]
    request = dict(event(), repository=repo, sha=commit)
    response = run(BUILD)
    response.update(repository={"full_name": repo}, head_repository={"full_name": repo}, head_sha=commit)
    for key, changes in {
        "fork": dict(head_repository={"full_name": "other/repo"}),
        "branch": dict(head_branch="feature"), "rerun": dict(run_attempt=2),
        "actor": dict(actor={"login": "fake"}), "failed": dict(conclusion="failure"),
        "wrong_run": dict(id=102),
    }.items():
        if key == defect:
            response.update(changes)
    status = "failure" if defect == "missing" else "success"
    name = "Verified " + candidate["main"] + " " + candidate["community"]
    jobs = [dict(name=("Verified " + "c"*40 + " " + "d"*40 if defect == "mismatch" else name),
                 conclusion=status)]
    api.get.side_effect = [response, workflow_file(FORCE if defect == "file" else BUILD),
                           {"jobs": jobs * (2 if defect == "ambiguous" else 1)}]
    if defect:
        with pytest.raises(Rejected):
            api.authenticate(request)
    else:
        assert api.authenticate(request) == {k: candidate[k] for k in ("main", "community")}


@pytest.mark.parametrize("defect", [None, "unconfirmed", "bot", "rerun", "stale", "changed_actor"])
def test_force_permissions(api, defect):
    request = run(FORCE)
    if defect == "bot":
        request["actor"]["type"] = "Bot"
    if defect == "rerun":
        request["run_attempt"] = 2
    if defect == "changed_actor":
        request["triggering_actor"]["id"] += 1
    if defect == "stale":
        api.head.return_value = "e"*40
    jobs = {"jobs": [dict(name="Confirm disconnection",
                          conclusion="skipped" if defect == "unconfirmed" else "success")]}
    api.get.side_effect = [request, workflow_file(FORCE), jobs]
    if defect:
        with pytest.raises(Rejected):
            api.authenticate(event(True))
    else:
        assert api.authenticate(event(True)) == request


def test_require_exact_merge_on_main(api):
    entry = dict(merged_at="now", merge_commit_sha=version(2)["main"],
                 base={"repo": {"full_name": MAIN}, "ref": "main"})
    api.get.return_value = [entry]
    api.merged(MAIN, version(2)["main"])
    for bad in [dict(entry, merged_at=None), dict(entry, merge_commit_sha="b"*40)]:
        api.get.return_value = [bad]
        with pytest.raises(Rejected):
            api.merged(MAIN, version(2)["main"])


@pytest.fixture
def manager(api, tmp_path, monkeypatch):
    for folder in ("requests", "queue", "failed"):
        (tmp_path / folder).mkdir()
    (tmp_path / "managed").touch()
    ctl.store(tmp_path / "policy.json", dict(automatic=True, github=True, ssh=True))
    os.utime(tmp_path / "policy.json", (time.time()-60, time.time()-60))
    manager = ctl.Manager(api, state=tmp_path, config=tmp_path, root=tmp_path, lock=tmp_path/"lock")
    data = manager.ledger()
    data.update(current=version(1), ready=version(2), latest=version(2), ready_at=time.time()-20)
    ctl.store(manager.file, data)
    api.authenticate = Mock(return_value=run(FORCE))
    api.merged = Mock()
    monkeypatch.setattr(ctl, "execute", Mock(return_value="deployed"))
    monkeypatch.setattr(ctl, "verify_image", Mock())
    monkeypatch.setattr(ctl, "status", lambda: "idle")
    return manager


@pytest.mark.parametrize("mode", ["automatic", "ssh", "github"])
def test_force_and_automatic(manager, mode):
    if mode == "github":
        manager.receive(event(True))
        manager.receive(event(True))
    else:
        assert manager.switch(mode, issued=time.time()) == "deployed"
    ctl.execute.assert_called_once()
    assert ctl.execute.call_args.kwargs["force"] == (mode != "automatic")
    assert manager.ledger()["current"] == version(2)
    assert manager.ledger()["ready"] is None


@pytest.mark.parametrize("denied", ["busy", "later", "no_candidate", "disabled", "revoked", "expired", "reenabled"])
def test_request_cannot_be_inherited(manager, denied):
    data = manager.ledger()
    if denied == "expired":
        manager.api.authenticate.return_value = run(FORCE, 130)
    if denied == "revoked":
        manager.api.head.return_value = "f"*40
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
            manager.receive(event(True))
    else:
        manager.receive(event(True))
    manager.api.head.return_value = version(2)["main"]
    ctl.store(manager.config / "policy.json", dict(github=True))
    os.utime(manager.config / "policy.json", (time.time()-60, time.time()-60))
    ctl.store(manager.file, data)
    manager.receive(event(True))
    ctl.execute.assert_not_called()


def test_withdrawn_commit_cannot_be_deployed(manager):
    manager.api.merged.side_effect = Rejected("no longer on main")
    assert manager.switch("ssh", issued=time.time()) == "unverified_source"
    ctl.execute.assert_not_called()


def test_ordering_and_replay(manager, monkeypatch):
    assert manager.switch("automatic", issued=time.time()) == "deployed"
    manager.api.authenticate.return_value = dict(main=version(3)["main"], community=version(3)["community"])
    monkeypatch.setattr(ctl, "build", Mock(return_value=version(3)))
    assert manager.receive(event()) == "queued"
    assert manager.receive(event()) == "duplicate"
    manager.build()
    assert manager.ledger()["ready"] == version(3)
    assert manager.switch("automatic", issued=time.time()) == "deployed"
    for record in [version(2), dict(version(3), number=8)]:
        assert not manager.allowed(manager.ledger(), record)
    for order in ["behind", "diverged"]:
        manager.api.order.return_value = order
        assert not manager.allowed(manager.ledger(), version(4))
    ctl.build.assert_called_once()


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
        assert manager.switch("automatic", issued=time.time()) == f"skipped_{condition}"
    ctl.execute.assert_not_called()


def test_failed_build_preserves_current(manager, monkeypatch):
    manager.api.authenticate.return_value = dict(main=version(3)["main"], community=version(3)["community"])
    monkeypatch.setattr(ctl, "build", Mock(side_effect=TimeoutError))
    original = manager.ledger()
    manager.receive(event())
    manager.build()
    assert manager.ledger() == original
    assert (manager.state / "failed/71.json").is_file()


def test_ingest_verifies_signed_fields_and_rejects_symlinks(manager, monkeypatch, tmp_path):
    inbox = tmp_path / "inbox"
    inbox.mkdir()
    ctl.store(inbox / "123-71.json", {"jwt": "stub", "mode": "github"})
    (inbox / "123-72.json").symlink_to(manager.file)
    monkeypatch.setattr(ctl, "verify", Mock(return_value=event()))
    manager.api.authenticate.return_value = {"main": "a"*40, "community": "b"*40}
    manager.ingest(inbox)
    ctl.verify.assert_called_once_with("stub")
    assert (manager.state / "queue/71.json").is_file() and manager.file.exists()
    assert not list(inbox.iterdir())
    ctl.execute.assert_not_called()


@pytest.mark.parametrize("rooms", ["occupied", "unknown"])
def test_automatic_skips_once_even_after_restart(manager, monkeypatch, rooms):
    monkeypatch.setattr(ctl.time, "sleep", Mock(side_effect=AssertionError("unexpected retry")))
    monkeypatch.setattr(ctl, "status", Mock(return_value=rooms))
    assert manager.automatic() == f"skipped_{rooms}"
    assert json.loads(manager.audit.read_text())["result"] == f"skipped_{rooms}"
    ctl.status.return_value = "idle"
    ctl.store(manager.config / "policy.json", {"automatic": True})
    ctl.store(manager.file, manager.ledger())
    restarted = ctl.Manager(manager.api, state=manager.state, config=manager.config,
                            root=manager.root, lock=manager.lock)
    assert restarted.automatic() == "already_attempted"
    ctl.status.assert_called_once()
    assert restarted.observe()["decision"] == "manual_only"
    assert restarted.ledger()["ready"] == version(2)
    assert restarted.ledger()["failed"] == []
    manager.api.merged.assert_not_called()
    manager.api.authenticate.assert_not_called()
    ctl.execute.assert_not_called()
    assert restarted.switch("automatic", issued=time.time()) == "deployed"
    assert not ctl.execute.call_args.kwargs["force"]


def test_automatic_drops_lock_conflict_but_allows_next_build(manager, monkeypatch):
    with ctl.exclusive(manager.lock):
        assert manager.automatic() == "skipped_busy"
    assert manager.automatic() == "already_attempted"
    ctl.execute.assert_not_called()
    monkeypatch.setattr(ctl, "build", Mock(return_value=version(3)))
    assert manager.stage(version(3)) == "ready"
    assert manager.automatic() == "deployed"
    assert manager.ledger()["current"] == version(3)
    ctl.execute.assert_called_once()


@pytest.mark.parametrize("mode", ["ssh", "github"])
def test_late_room_blocks_automatic_but_preserves_force(manager, mode):
    ctl.execute.return_value = "waiting"
    assert manager.automatic() == "skipped_occupied"
    assert manager.ledger()["current"] == version(1)
    assert manager.ledger()["last"] == "skipped_occupied"
    assert manager.automatic() == "already_attempted"
    ctl.execute.assert_called_once()
    ctl.execute.return_value = "deployed"
    if mode == "ssh":
        assert manager.switch(mode, issued=time.time()) == "deployed"
    else:
        manager.api.authenticate.return_value = run(FORCE, seconds=0)
        assert manager.receive(event(True)) == "deployed"
    assert ctl.execute.call_args.kwargs["force"]


def test_automatic_attempt_cannot_switch_a_newer_build(manager, monkeypatch):
    switch = manager.switch

    def replace_candidate(*args, **kwargs):
        ctl.store(manager.file, dict(manager.ledger(), ready=version(3), latest=version(3)))
        return switch(*args, **kwargs)

    monkeypatch.setattr(manager, "switch", replace_candidate)
    assert manager.automatic() == "superseded"
    ctl.execute.assert_not_called()
    assert manager.automatic() == "deployed"


def test_disabled_and_dry_run_do_not_consume_automatic_attempt(manager, monkeypatch):
    ctl.store(manager.config / "policy.json", {"paused": True, "automatic": True})
    assert manager.automatic() == "disabled"
    ctl.store(manager.config / "policy.json", {"automatic": True})
    monkeypatch.setattr(ctl, "status", lambda: "occupied")
    assert manager.observe()["decision"] == "would_skip"
    assert manager.switch("automatic", issued=time.time(), dry=True) == "skipped_occupied"
    assert not manager.audit.exists()
    monkeypatch.setattr(ctl, "status", lambda: "idle")
    assert manager.automatic() == "deployed"
    assert manager.automatic() == "inactive"


def test_missing_community_tree_rejected(tmp_path):
    with pytest.raises(FileNotFoundError):
        release_check.plugins(tmp_path, image=False)
