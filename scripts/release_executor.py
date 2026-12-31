"""Single-writer image cutovers. The caller owns the release lock and request ledger."""

from __future__ import annotations

import argparse
import fcntl
import http.client
import json
import os
import re
import socket
import ssl
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path

from scripts.ingress import APPLICATION_CONTAINER, load_ingress_config
from scripts.release_build import verify_image
from scripts.release_source import FIELDS, validate

STATE = Path("/var/lib/game-hall-release")
LOCK = Path("/run/lock/game-hall-release.lock")
CONTROL = ("python", "-m", "backend.app.release_control")
ONESHOT = ("run", "--rm", "--no-deps", "-T", "--pull", "never")
POLLING = "/socket.io/?EIO=4&transport=polling"
SCHEMA = """
import json, os
from sqlalchemy import create_engine, text
if os.getuid() != 10001:
    raise SystemExit(1)
with create_engine(os.environ["DATABASE_URL"]).connect() as db:
    print(json.dumps(db.execute(text("SELECT version_num FROM alembic_version")).scalar_one()))
"""
ERRORS = (OSError, ValueError, LookupError, TypeError, RuntimeError,
          subprocess.SubprocessError, http.client.HTTPException)


class ReleaseCheckFailed(RuntimeError):
    """Only fixed, non-sensitive reason codes may be logged."""


def require(condition: object, reason: str = "invariant_failed") -> None:
    if not condition:
        raise ReleaseCheckFailed(reason)


def version(record: dict) -> dict:
    validate(record)
    return {key: record[key] for key in FIELDS}


def write_record(path: Path, data: dict, *, append: bool = False) -> None:
    # Sync rollback intent before touching the new writer, including the directory entry.
    flags = os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW | (os.O_APPEND if append else os.O_TRUNC)
    with os.fdopen(os.open(path, flags, 0o600), "w") as stream:
        stream.write(json.dumps(data, sort_keys=True) + "\n")
        stream.flush()
        os.fsync(stream.fileno())
    sync_parent(path)


def sync_parent(path: Path) -> None:
    directory = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def validate_receipt(receipt: dict, *, sealed: bool, empty: bool) -> None:
    for key in ("batch", "active", "room_hash"):
        require(re.fullmatch("[0-9a-f]{64}", receipt[key]))
    for key in ("generation", "rooms", "seats"):
        require(type(receipt[key]) is int and receipt[key] >= 0)
    require(isinstance(receipt["nonce"], str) and bool(receipt["nonce"]) == sealed)
    if empty:
        require(receipt["rooms"] == receipt["seats"] == 0)


class Cutover:
    def __init__(self, root: Path, state: Path, current: dict, candidate: dict):
        self.root, self.state = root, state
        self.old, self.new = version(current), version(candidate)
        self.marker = root / ".maintenance" / "enabled"
        self.started = False
        self.ingress = load_ingress_config(root / ".env")
        require(self.ingress.https_enabled and self.ingress.domain)
        self.policy = state / "compatibility" / (
            self.old["image"][-64:] + "-" + self.new["image"][-64:] + ".json"
        )
        self.migration = self.old["migration"] != self.new["migration"]

    def audit(self, stage: str, **details: str) -> None:
        write_record(self.state / "transitions.jsonl", {
            "time": time.time(), "stage": stage, "number": self.new["number"],
            "from": self.old["image"], "to": self.new["image"], **details,
        }, append=True)

    def approved(self, purpose: str) -> bool:
        if not self.policy.exists():
            return False
        proof = json.loads(self.policy.read_text())
        validate(proof["current"])
        validate(proof["candidate"])
        return (proof["current"] == self.old and proof["candidate"] == self.new
                and proof.get(purpose) is True)

    def run(self, *args: str, image: str = "", data: dict | None = None,
            timeout: int = 60, allow_busy: bool = False) -> str:
        env = os.environ.copy()
        if image:
            env["GAME_HALL_RELEASE_IMAGE"] = image
            args = ("docker", "compose", "-p", "game-hall", "-f", "compose.yaml",
                    "-f", "compose.https.yaml", "-f", "compose.release.yaml", *args)
        result = subprocess.run(
            args, cwd=self.root, env=env, text=True, capture_output=True, timeout=timeout,
            input=json.dumps(data) + "\n" if data is not None else "",
        )
        if result.returncode and allow_busy and result.returncode == 1:
            reply = json.loads(result.stdout)
            require(reply["ok"] is False and reply["reason"] == "busy")
        else:
            result.check_returncode()
        return result.stdout.strip()

    def control(self, cid: str, action: str, data: dict | None = None) -> dict:
        reply = json.loads(self.run("docker", "exec", "-i", cid, *CONTROL, action,
                                   data=data, allow_busy=action == "prepare"))
        if action == "prepare" and reply["ok"] is False and reply["reason"] == "busy":
            return reply
        require(reply["ok"] is True)
        return reply

    def writers(self) -> list[str]:
        return self.run("docker", "ps", "--no-trunc", "-q", "--filter",
                        "label=com.docker.compose.project=game-hall", "--filter",
                        "label=com.docker.compose.service=app").split()

    def inspect(self) -> dict:
        # Keep inspect output local. Environment variables contain credentials.
        return json.loads(self.run("docker", "inspect", "--type", "container",
                                   APPLICATION_CONTAINER))[0]

    def active(self, release: dict, restart: str) -> str:
        info = self.inspect()
        cid = info["Id"]
        require(info["State"]["Status"] == "running" and self.writers() == [cid], "unexpected_writer")
        require(info["HostConfig"]["RestartPolicy"]["Name"] == restart)
        require(info["Config"]["User"] == "10001:10001")
        require(info["Config"]["Image"] == release["image"])
        require(info["Image"] == self.run("docker", "image", "inspect", "--format",
                                         "{{.Id}}", release["image"]))
        return cid

    def schema(self, cid: str, revision: str) -> None:
        require(json.loads(self.run("docker", "exec", cid, "python", "-c", SCHEMA)) == revision,
                "schema_mismatch")

    def stopped(self, cid: str) -> None:
        info = self.inspect()
        require(info["Id"] == cid and not self.writers(), "unexpected_writer")
        require(info["HostConfig"]["RestartPolicy"]["Name"] == "no")
        status = info["State"]
        require(status["Status"] == "exited" and status["ExitCode"] in (0, 143)
                and not status["OOMKilled"] and not status["Error"], "abnormal_exit")

    def check_stopped(self, release: dict, receipt: dict) -> dict:
        result = json.loads(self.run(*ONESHOT, "app", *CONTROL, "check-stopped",
                                     image=release["image"], data=receipt))
        require(result["ok"] is True and (not receipt or result["receipt"] == receipt),
                "sealed_generation_changed")
        return result["receipt"]

    def preflight(self, release: dict) -> None:
        image = release["image"]
        self.run("config", "--quiet", image=image)
        verify_image(release)
        self.retain(image)

    def retain(self, image: str) -> None:
        self.run(sys.executable, "scripts/preserve_release_assets.py", "--image", image,
                 "--directory", str(self.root / ".release-assets"), timeout=180)

    def request(self, path: str, target: str, body: bytes | None = None) -> tuple:
        domain = self.ingress.domain
        if target == "app":
            conn = http.client.HTTPConnection("127.0.0.1", self.ingress.app_host_port, timeout=5)
        else:
            conn = http.client.HTTPSConnection(domain, timeout=5)
            if target == "caddy":
                sock = socket.create_connection(("127.0.0.1", 443), timeout=5)
                conn.sock = ssl.create_default_context().wrap_socket(sock, server_hostname=domain)
        try:
            conn.request("GET" if body is None else "POST", path, body)
            with conn.getresponse() as response:
                return response.status, response.headers, response.read(512 * 1024)
        finally:
            conn.close()

    def closed(self) -> None:
        require(self.marker.is_file())
        for path in ("/", "/api/health", POLLING):
            status, headers, _ = self.request(path, "caddy")
            require(status == 503 and headers.get("X-Game-Hall-Maintenance") == "1",
                    "maintenance_not_confirmed")

    def healthy(self, target: str) -> bool:
        try:
            status, _, data = self.request("/api/health", target)
            health = json.loads(data)
            require(status == 200 and all(health[key] == "ok" for key in ("status", "database", "redis")))
            status, _, data = self.request("/", target)
            script = re.search(rb'src="(/assets/[a-zA-Z0-9._-]+\.js)"', data)
            require(status == 200 and script)
            status, headers, data = self.request(script[1].decode(), target)
            require(status == 200 and data and "javascript" in headers.get("Content-Type", ""))
            status, _, data = self.request(POLLING, target)
            require(status == 200 and data.startswith(b"0{"))
            sid = json.loads(data[1:])["sid"]
            require(re.fullmatch("[a-zA-Z0-9_-]+", sid))
            self.request(POLLING + "&sid=" + sid, target, b"1")
            return True
        except ERRORS:
            return False

    def ready(self, cid: str, release: dict) -> dict:
        status = self.control(cid, "status")
        require(status["phase"] == "running" and status["ready"] is True
                and status["plugins"] == release["plugins"])
        return status

    def seal(self, cid: str, *, force: bool) -> dict | None:
        reply = self.control(cid, "force" if force else "prepare", {})
        if not reply["ok"]:
            return None  # Only an explicitly cancelled, busy prepare can reach this.
        receipt = reply["receipt"]
        validate_receipt(receipt, sealed=True, empty=not force)
        require(self.control(cid, "status")["phase"] == "sealed")
        write_record(self.state / "sealed.json", receipt)
        self.audit("sealed")
        return receipt

    def stop(self, cid: str, release: dict, receipt: dict) -> None:
        require(self.writers() == [cid])
        self.run("docker", "update", "--restart=no", cid)
        require(self.active(release, "no") == cid)
        # A timed-out client must never cause Docker to escalate SIGTERM to SIGKILL.
        self.run("docker", "stop", "--timeout", "-1", cid, timeout=90)
        self.stopped(cid)
        self.check_stopped(release, receipt)
        self.audit("stopped_verified")

    def verify(self, release: dict, receipt: dict, *, first: bool = False) -> tuple[str, dict, bool]:
        cid = self.active(release, "no")
        deadline = time.monotonic() + 90
        while True:
            try:
                status = self.control(cid, "status")
                break
            except (RuntimeError, subprocess.CalledProcessError):
                if time.monotonic() >= deadline or self.writers() != [cid]:
                    raise
                time.sleep(1)
        require(status["phase"] == ("running" if first else "restoring"))
        require(status["plugins"] == release["plugins"], "plugin_mismatch")
        self.schema(cid, self.new["migration"])
        self.audit("verify_first" if first else "verify")
        result = self.control(cid, "verify", receipt)
        restored = result["receipt"]
        validate_receipt(restored, sealed=False, empty=first)
        expired = result["expired"]
        require(restored["batch"] == receipt["batch"]
                and restored["generation"] == receipt["generation"] + 1
                and type(expired) is int and expired >= 0
                and restored["rooms"] + expired == receipt["rooms"]
                and restored["seats"] <= receipt["seats"]
                and (expired or restored["seats"] == receipt["seats"]), "restore_mismatch")
        self.ready(cid, release)
        self.audit("data_verified")
        return cid, restored, self.healthy("app")

    def start(self, previous: str, release: dict, receipt: dict) -> tuple[str, dict, bool]:
        self.stopped(previous)
        self.check_stopped(release, receipt)
        self.closed()
        self.stopped(previous)
        self.audit("starting_app")
        self.run("up", "-d", "--no-deps", "--no-build", "--pull", "never",
                 "--force-recreate", "app", image=release["image"], timeout=120)
        return self.verify(release, receipt)

    def promote(self, cid: str, release: dict) -> None:
        self.closed()
        require(self.active(release, "no") == cid)
        self.run("docker", "update", "--restart=unless-stopped", cid)
        require(self.active(release, "unless-stopped") == cid)
        self.ready(cid, release)
        self.audit("internal_checks_passed")

    def switch(self, old_cid: str, *, force: bool, rollback: bool) -> str:
        self.closed()
        require(self.active(self.old, "unless-stopped") == old_cid)
        self.audit("force" if force else "prepare")
        receipt = self.seal(old_cid, force=force)
        if receipt is None:
            self.ready(old_cid, self.old)
            return "waiting"
        self.stop(old_cid, self.old, receipt)
        if self.migration:
            require(self.approved("migration") and self.approved("rollback"))
            self.check_stopped(self.new, receipt)
            self.audit("migrating")
            self.run(*ONESHOT, "migrate", image=self.new["image"], timeout=600)
            self.audit("migrated")
        cid, restored, healthy = self.start(old_cid, self.new, receipt)
        if healthy:
            self.promote(cid, self.new)
            return "deployed"

        # Only an application probe failure after successful data verification
        # permits a single reverse handoff. Never retry a failed restore or DDL.
        require(rollback and self.approved("rollback"), "unhealthy_without_rollback_evidence")
        self.closed()
        require(self.active(self.new, "no") == cid)
        self.ready(cid, self.new)
        self.schema(cid, self.new["migration"])
        self.audit("rollback_started")
        fresh = self.seal(cid, force=force)
        require(fresh and all(fresh[k] == restored[k] for k in ("batch", "room_hash", "rooms", "seats"))
                and fresh["generation"] == restored["generation"] + 1
                and fresh["nonce"] != receipt["nonce"], "unexpected_write_before_rollback")
        self.stop(cid, self.new, fresh)
        previous, _, healthy = self.start(cid, self.old, fresh)
        require(healthy, "rollback_unhealthy")
        self.promote(previous, self.old)
        return "rolled_back"

    def perform(self, *, force: bool, guard: Callable[[], bool] | None = None) -> str:
        if self.marker.exists() or self.marker.is_symlink():
            return "maintenance"
        require(self.new["number"] > self.old["number"] and self.new["image"] != self.old["image"])
        require(not (self.state / "attention.json").exists())
        self.audit("preflight")
        rollback = self.approved("rollback")
        require(not self.migration or (rollback and self.approved("migration")),
                "migration_evidence_required")
        old_cid = self.active(self.old, "unless-stopped")
        if self.ready(old_cid, self.old)["idle"] is not True and not force:
            return "waiting"
        self.schema(old_cid, self.old["migration"])
        self.preflight(self.old)
        self.preflight(self.new)
        require(self.healthy("app"), "previous_unhealthy")
        if self.ready(old_cid, self.old)["idle"] is not True and not force:
            return "waiting"
        if guard is not None and guard() is not True:
            self.audit("expired")
            return "expired"
        self.audit("closing")
        with self.marker.open("x") as marker:
            self.started = True
            os.fsync(marker.fileno())
            sync_parent(self.marker)
            result = self.switch(old_cid, force=force, rollback=rollback)
            self.audit("reopening_" + result)
            require(os.path.samestat(os.fstat(marker.fileno()), self.marker.lstat()))
            self.marker.unlink()
            sync_parent(self.marker)
        # From this point on, players may have written new state. Never re-close.
        public = self.healthy("public")
        if not public or (result == "rolled_back" and self.migration):
            write_record(self.state / "attention.json", {
                "number": self.new["number"], "public": public, "result": result,
                "database": (self.old if result == "waiting" else self.new)["migration"],
            })
        self.audit("public_ok" if public else "public_failed")
        return result


def execute(root: Path, state_dir: Path, current: dict, candidate: dict, *,
            force: bool, guard: Callable[[], bool] | None = None) -> str:
    """Called once under the host lock. Never replay a partly completed handoff."""
    try:
        cutover = Cutover(root, state_dir, current, candidate)
    except ERRORS:
        return "rejected"
    try:
        return cutover.perform(force=force, guard=guard)
    except ERRORS as error:
        result = "maintenance" if cutover.started or cutover.marker.exists() else "rejected"
        reason = str(error) if isinstance(error, ReleaseCheckFailed) else type(error).__name__
        cutover.audit(result, reason=reason)
        return result


def bootstrap(action: str, root: Path, state: Path, record: dict) -> None:
    """Manual first adoption only. Never start/stop a service or remove maintenance."""
    task = Cutover(root, state, record, record)
    require(not (state / "managed").exists() and not (state / "first-verified.json").exists())
    ledger = json.loads((state / "ledger.json").read_text())
    require(ledger["ready"] == task.new and not ledger["current"] and not ledger.get("in_progress"))
    task.closed()
    handoff = state / "first-check.json"
    if action == "first-check":
        original = task.inspect()
        cid = original["Id"]
        task.stopped(cid)
        task.retain(original["Image"])
        task.preflight(task.new)
        receipt = task.check_stopped(task.new, {})
        validate_receipt(receipt, sealed=False, empty=True)
        task.stopped(cid)
        write_record(handoff, {"version": task.new, "receipt": receipt,
                               "original_image": original["Image"], "original_container": cid})
        task.audit("first_checked")
    else:
        previous = json.loads(handoff.read_text())
        require(action == "first-verify" and previous["version"] == task.new)
        validate_receipt(previous["receipt"], sealed=False, empty=True)
        cid, _, healthy = task.verify(task.new, previous["receipt"], first=True)
        require(healthy)
        task.promote(cid, task.new)
        write_record(state / "first-verified.json", task.new)


def main() -> int:
    parser = argparse.ArgumentParser(description=bootstrap.__doc__)
    parser.add_argument("action", choices=("first-check", "first-verify"))
    parser.add_argument("candidate", type=Path)
    args = parser.parse_args()
    try:
        require(os.geteuid() == 0)
        with os.fdopen(os.open(LOCK, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), "r+") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            bootstrap(args.action, Path(__file__).resolve().parents[1], STATE,
                      json.loads(args.candidate.read_text()))
    except ERRORS:
        print("First adoption check failed. Keep maintenance enabled.", file=sys.stderr)
        return 1
    print(f"{args.action} passed. Maintenance remains enabled.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
