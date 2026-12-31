"""Exercise the real executor against a simulated Docker daemon and ingress."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import pytest

from scripts import release_executor as executor


def version(number: int) -> dict:
    return {
        "number": number, "main": str(number) * 40, "community": "c" * 40,
        "plugins": ["plugin-one"], "migration": "20261219_22",
        "image": "ghcr.io/touourin/game-hall@sha256:" + str(number) * 64,
    }


class Host:
    def __init__(self, root: Path):
        self.root = root
        self.state = root / "state"
        self.state.mkdir()
        self.marker = root / ".maintenance/enabled"
        self.marker.parent.mkdir()
        (root / ".env").write_text("HTTPS_ENABLED=1\nHTTPS_DOMAIN=example.org\n")
        self.old, self.new = version(1), version(2)
        self.running, self.policy = True, "unless-stopped"
        self.phase, self.image = "running", self.old["image"]
        self.cid = "initial"
        self.database = self.old["migration"]
        self.failure = ""
        self.events = []
        self.receipt = {"batch": "b" * 64, "active": "c" * 64, "room_hash": "d" * 64, "nonce": "",
                        "generation": 40, "rooms": 0, "seats": 0}

    def approve(self, **changes):
        proof = {"current": self.old, "candidate": self.new, "migration": True, "rollback": True}
        path = executor.Cutover(self.root, self.state, self.old, self.new).policy
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps({**proof, **changes}))

    def release(self, force=False):
        return executor.execute(self.root, self.state, self.old, self.new, force=force)

    def stages(self):
        return [json.loads(line)["stage"] for line in
                (self.state / "transitions.jsonl").read_text().splitlines()]

    def control(self, action, stdin):
        if action == "status":
            return {"ok": True, "ready": self.phase == "running",
                    "idle": self.receipt["rooms"] == 0, "phase": self.phase,
                    "plugins": [] if self.failure == "plugin" and self.cid != "initial"
                    else self.old["plugins"]}
        self.events.append(action)
        assert self.marker.exists()
        if action == "check-stopped":
            assert not self.running and (not stdin or stdin == self.receipt)
            if self.failure == "readback":
                return {"ok": True, "receipt": dict(self.receipt, generation=0)}
        elif action == "verify":
            assert stdin == self.receipt
            if self.failure == "restore":
                return {"ok": False, "reason": "handoff_failed"}
            self.receipt.update(nonce="", generation=stdin["generation"] + 1)
            self.phase = "running"
            if self.failure in {"expiry", "lost_room"}:
                self.receipt.update(rooms=0, seats=0)
            return {"ok": True, "receipt": self.receipt, "expired": int(self.failure == "expiry")}
        else:
            assert action in ("force", "prepare") and stdin == {}
            if self.failure == "save":
                return {"ok": False, "reason": "handoff_failed"}
            if self.failure == "race":
                return {"ok": False, "reason": "busy"}
            self.phase = "sealed"
            self.receipt.update(nonce=self.cid, generation=self.receipt["generation"] + 1)
            if self.failure == "unexplained_write" and self.cid == "app1":
                self.receipt["room_hash"] = "e" * 64
            if self.failure == "no_seal":
                self.receipt.update(nonce="")
        return {"ok": True, "receipt": self.receipt}

    def docker(self, args, *, cwd, env, input, **options):
        assert cwd == self.root
        out = ""
        code = 0
        if args[1] == "scripts/preserve_release_assets.py":
            assert not self.marker.exists() or not self.running
            self.events.append("retain")
            code = int(self.failure == "asset_collision")
        elif args[1] == "compose":
            assert args[2:10] == ("-p", "game-hall", "-f", "compose.yaml",
                                  "-f", "compose.https.yaml", "-f", "compose.release.yaml")
            image = env["GAME_HALL_RELEASE_IMAGE"]
            assert image in (self.old["image"], self.new["image"])
            if args[10] == "run":
                assert args[11:16] == ("--rm", "--no-deps", "-T", "--pull", "never")
                assert not self.running
                if args[16] == "app":
                    assert args[17:] == (*executor.CONTROL, "check-stopped")
                    out = json.dumps(self.control("check-stopped", json.loads(input)))
                else:
                    assert args[16:] == ("migrate",) and image == self.new["image"]
                    self.events.append("migration")
                    self.database = self.new["migration"]
                    code = int(self.failure == "migration")
            elif args[10] == "up":
                assert args[11:] == ("-d", "--no-deps", "--no-build", "--pull", "never",
                                     "--force-recreate", "app")
                assert not self.running and self.marker.is_file()
                self.events.append("start")
                self.cid = "app" + str(self.events.count("start"))
                self.running, self.phase, self.image = True, "restoring", image
            else:
                assert args[10:] == ("config", "--quiet")
        elif args[1] == "ps":
            out = self.cid if self.running else ""
            if not self.running and self.failure == "writer":
                out = "another"
        elif args[1] == "inspect":
            out = json.dumps([{
                "Id": self.cid, "Image": "config-id-" + self.image,
                "HostConfig": {"RestartPolicy": {"Name": self.policy}},
                "Config": {"User": "10001:10001", "Image": self.image},
                "State": {"Status": "running" if self.running else "exited", "Error": "",
                          "ExitCode": 137 if self.failure == "killed" else 143, "OOMKilled": False},
            }])
        elif args[1] == "image":
            out = "config-id-" + args[-1]
        elif args[1] == "update":
            assert args[-1] == self.cid
            self.policy = args[2].split("=")[1]
        elif args[1] == "stop":
            assert self.policy == "no" and args[2:] == ("--timeout", "-1", self.cid)
            assert self.phase == "sealed"
            if self.cid != "initial":
                assert "rollback_started" in self.stages()
            self.events.append("stop")
            if self.failure == "timeout":
                raise subprocess.TimeoutExpired(args, 90)
            self.running = False
        else:
            assert args[1] == "exec" and self.running
            if args[2] == "-i":
                assert args[3] == self.cid
                result = self.control(args[-1], json.loads(input) if input else None)
                code = int(not result["ok"])
                out = json.dumps(result)
            else:
                assert args[-1] == executor.SCHEMA
                out = json.dumps(self.database)
        return subprocess.CompletedProcess(args, code, out, "")

    def request(self, path, target, body=None):
        if target == "caddy":
            assert self.marker.is_file()
            return 503, {"X-Game-Hall-Maintenance": "0" if self.failure == "ingress" else "1"}, b""
        if target == "public":
            assert not self.marker.exists()
            if self.failure == "public":
                raise TimeoutError()
        if self.cid != "initial" and (self.failure in {"both_unhealthy", "unexplained_write"}
                                      or self.failure == "unhealthy" and self.cid == "app1"):
            return 503, {}, b"{}"
        if path == "/api/health":
            return 200, {}, b'{"status":"ok","database":"ok","redis":"ok"}'
        if path == "/":
            return 200, {}, b'<script src="/assets/index-testtest.js"></script>'
        if path.startswith("/assets"):
            return 200, {"Content-Type": "text/javascript"}, b"test"
        if body:
            assert path.endswith("&sid=tmp") and body == b"1"
            return 200, {}, b"ok"
        assert path == executor.POLLING
        return 200, {}, b'0{"sid":"tmp"}'


@pytest.fixture
def host(tmp_path, monkeypatch):
    runtime = Host(tmp_path)
    monkeypatch.setattr(executor.subprocess, "run", runtime.docker)
    monkeypatch.setattr(executor, "verify_image", lambda record: executor.validate(record))
    monkeypatch.setattr(executor.Cutover, "request", runtime.request)
    return runtime


def test_expired_force_after_preflight_never_touches_ingress_or_player_sessions(host):
    def guard():
        assert host.events == ["retain", "retain"] and not host.marker.exists()
        return False

    result = executor.execute(host.root, host.state, host.old, host.new, force=True, guard=guard)
    assert result == "expired" and host.stages()[-1] == "expired"
    assert "force" not in host.events and not host.marker.exists()


def test_empty_release_preserves_assets_and_transfers_single_writer(host):
    assert host.release() == "deployed"
    assert host.events == ["retain", "retain", "prepare", "stop", "check-stopped",
                           "check-stopped", "start", "verify"]
    assert not host.marker.exists() and host.policy == "unless-stopped"
    assert host.image == host.new["image"] and host.stages()[-1] == "public_ok"


def test_busy_waits_then_force_accepts_only_verified_expiry(host):
    host.receipt.update(rooms=1, seats=3)
    assert host.release() == "waiting" and not host.events
    host.failure = "expiry"
    assert host.release(force=True) == "deployed"
    assert host.events.count("force") == 1


def test_admission_race_resumes_without_stopping(host):
    host.failure = "race"
    assert host.release() == "waiting"
    assert host.running and not host.marker.exists() and host.events[-1] == "prepare"


@pytest.mark.parametrize("failure", ["save", "ingress", "no_seal", "timeout", "writer", "killed",
                                     "readback", "plugin", "restore", "lost_room"])
def test_unsafe_or_ambiguous_state_blocks_even_authorized_rollback(host, failure):
    host.approve()
    host.failure = failure
    host.receipt.update(rooms=1, seats=2)
    assert host.release(force=True) == "maintenance"
    assert host.marker.exists() and "rollback_started" not in host.stages()
    if failure in {"save", "no_seal", "ingress", "timeout"}:
        assert host.running and host.cid == "initial"
    if failure not in {"restore", "plugin", "lost_room"}:
        assert "start" not in host.events
    events = host.events.copy()
    assert host.release(force=True) == "maintenance" and host.events == events


def test_preflight_failure_keeps_original_online(host):
    host.failure = "asset_collision"
    assert host.release(force=True) == "rejected"
    assert not host.marker.exists() and host.running and "force" not in host.events


def test_migration_requires_exact_two_way_evidence_before_maintenance(host):
    host.new["migration"] = "next"
    for overrides in ({}, {"candidate": dict(host.new, community="e" * 40)},
                      {"migration": False}, {"rollback": False}, {"rollback": 1}):
        if overrides:
            host.approve(**overrides)
        assert host.release(force=True) == "rejected"
        assert not host.marker.exists() and not host.events
    host.approve()
    host.failure = "migration"
    assert host.release(force=True) == "maintenance"
    assert host.events[-1] == "migration" and "rollback_started" not in host.stages()


def test_unknown_compatibility_does_not_rollback(host):
    host.failure = "unhealthy"
    host.approve(current=dict(host.old, main="d" * 40))
    assert host.release() == "maintenance"
    assert host.events.count("start") == 1


def test_unexplained_write_after_verification_keeps_latest_process_in_maintenance(host):
    host.approve()
    host.failure = "unexplained_write"
    assert host.release(force=True) == "maintenance"
    assert host.events.count("stop") == 1 and host.cid == "app1"
    assert host.running and host.marker.exists()


@pytest.mark.parametrize("failure", ["unhealthy", "both_unhealthy"])
def test_one_rollback_only_with_fresh_seal_and_no_database_downgrade(host, failure):
    host.new["migration"] = "next"
    host.approve()
    host.failure = failure
    result = host.release()
    assert host.stages().count("rollback_started") == 1
    assert host.events.count("start") == host.events.count("prepare") == 2
    assert host.events.count("migration") == 1
    assert host.database == "next" and host.image == host.old["image"]
    assert json.loads((host.state / "sealed.json").read_text())["nonce"] == "app1"
    if failure == "unhealthy":
        assert result == "rolled_back" and not host.marker.exists()
        assert (host.state / "attention.json").exists()
    else:
        assert result == "maintenance" and host.marker.exists()


def test_post_open_failure_never_recloses_or_reuses_authorization(host):
    host.failure = "public"
    host.approve()
    assert host.release(force=True) == "deployed"
    assert host.events.count("force") == host.events.count("start") == 1
    assert (host.state / "attention.json").exists() and not host.marker.exists()
    assert "rollback_started" not in host.stages()


def test_manual_first_adoption_requires_stopped_empty_baseline_and_same_version(host):
    def first(action):
        executor.bootstrap(action, host.root, host.state, host.new)

    host.marker.touch()
    ledger = host.state / "ledger.json"
    ledger.write_text(json.dumps({"ready": host.old, "current": None}))
    with pytest.raises(RuntimeError):
        first("first-check")
    ledger.write_text(json.dumps({"ready": host.new, "current": None}))
    with pytest.raises(RuntimeError):
        first("first-check")
    host.running, host.policy = False, "no"
    host.receipt.update(rooms=1, seats=2)
    with pytest.raises(RuntimeError):
        first("first-check")
    host.receipt.update(rooms=0, seats=0)
    host.events.clear()
    first("first-check")
    assert host.events == ["retain", "retain", "check-stopped"]
    host.running, host.image = True, host.new["image"]
    with pytest.raises(RuntimeError):
        executor.bootstrap("first-verify", host.root, host.state, host.old)
    first("first-verify")
    assert json.loads((host.state / "first-verified.json").read_text()) == host.new
    assert host.marker.exists() and host.policy == "unless-stopped"
    assert not {"start", "stop", "force", "prepare"} & set(host.events)
