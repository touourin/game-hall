"""Event-driven local builds, room-safe cutovers and one-shot force requests. Run as a module."""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import re
import stat
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError

from scripts.release_executor import LOCK, STATE, Cutover, execute, sync_parent, write_record
from scripts.release_build import build, verify_image
from scripts.release_notify import verify
from scripts.release_source import (
    COMMUNITY, MAIN, ROOT, TTL, Github, Rejected, require, timestamp, validate,
)


CONFIG = Path("/etc/game-hall-release")
INBOX = Path("/var/lib/game-hall-notify/inbox")


def read(path, default=None):
    if not path.exists():
        return default
    return json.loads(path.read_text())


def store(path, info):
    temp = path.with_suffix(".new")
    write_record(temp, info)
    temp.replace(path)
    fd = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


@contextmanager
def exclusive(lock, *, wait=False):
    with os.fdopen(os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), "a") as file:
        fcntl.flock(file, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
        yield


def status():
    try:
        data = json.loads(subprocess.check_output(
            ["docker", "exec", "game-hall-app", "python", "-m", "backend.app.release_control", "status"],
            timeout=7, stderr=subprocess.DEVNULL))
        if data.get("ok") is True and data.get("ready") is True:
            if data.get("idle") is True:
                return "idle"
            if data.get("idle") is False:
                return "occupied"
    except (OSError, subprocess.SubprocessError, ValueError, AttributeError):
        pass
    return "unknown"


def pair(record):
    return record["main"] + ":" + record["community"]


def follows(api, old, new):
    if pair(old) == pair(new) or new["number"] <= old["number"]:
        return False
    return all(api.order(repo, old[key], new[key]) in ("ahead", "identical")
               for repo, key in ((MAIN, "main"), (COMMUNITY, "community")))


class Manager:
    def __init__(self, api, *, state=STATE, config=CONFIG, root=ROOT, lock=LOCK):
        self.api, self.state, self.config, self.root, self.lock = api, state, config, root, lock
        self.file = state / "ledger.json"
        self.audit = state / "events.jsonl"
        self.marker = root / ".maintenance/enabled"

    def event(self, result, **details):
        write_record(self.audit, {"at": time.time(), "result": result, **details}, append=True)

    def settings(self):
        return read(self.config / "policy.json", {})

    def enabled(self, mode):
        policy = self.settings()
        return policy.get("paused", False) is False and policy.get(mode) is True

    def ledger(self):
        return read(self.file, {"seen": [], "failed": [], "ready": None, "current": None})

    def blocked(self, data):
        return bool(data.get("in_progress") or (self.state / "attention.json").exists()
                    or self.marker.exists() or self.marker.is_symlink())

    def allowed(self, data, candidate):
        validate(candidate)
        if pair(candidate) in data["failed"] or pair(candidate) in data["seen"]:
            return False
        previous = data.get("latest") or data["current"]
        return not previous or follows(self.api, previous, candidate)

    def receive(self, event):
        # Keep a root-owned replay barrier independent of the HTTP listener.
        request = event["run_id"]
        ticket = self.state / "requests" / str(request)
        if ticket.exists():
            return "duplicate"
        result = self.api.authenticate(event)
        try:
            with ticket.open("x") as f:
                f.write(str(event["issued"]))
                f.flush()
                os.fsync(f.fileno())
        except FileExistsError:
            return "duplicate"
        if event["mode"] == "github":
            # Never defer an interrupt request to a subsequent build or switch.
            try:
                return self.switch("github", issued=timestamp(result["created_at"]), run=result)
            except BlockingIOError:
                return "busy"
        store(self.state / "queue" / f"{request}.json", result)
        return "queued"

    def ingest(self, inbox=INBOX):
        for path in sorted(inbox.glob("*.json")):
            try:
                require(re.fullmatch(r"[0-9]+-[0-9]+[.]json", path.name), "invalid filename")
                fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
                with os.fdopen(fd, "rb") as stream:
                    info = os.fstat(fd)
                    require(stat.S_ISREG(info.st_mode) and info.st_size <= 16384, "bad notification")
                    token = json.loads(stream.read(16385))["jwt"]
                event = verify(token)
                for attempt in range(3):
                    try:
                        result = self.receive(event)
                        break
                    except OSError:
                        if attempt == 2:
                            raise
                        time.sleep(3)
                self.event(result, request=event["run_id"], actor=event["actor"])
            except (OSError, ValueError, LookupError, TypeError, RecursionError) as error:
                self.event("notification_rejected", reason=type(error).__name__)
            finally:
                path.unlink(missing_ok=True)

    def stage(self, source):
        # The builder owns a separate lock so a ready candidate can still switch.
        with exclusive(self.state / "build.lock"):
            require(not self.settings().get("paused", False), "paused")
            data = self.ledger()
            previous = data.get("latest") or data["current"]
            number = previous["number"] + 1 if previous else 1
            if pair(source) in data["failed"] + data["seen"] or (
                previous and not follows(self.api, previous, dict(source, number=number))
            ):
                return "duplicate_or_older"
            self.api.merged(MAIN, source["main"])
            self.api.merged(COMMUNITY, source["community"])
            candidate = build(source["main"], source["community"], number)
            with exclusive(self.lock, wait=True):
                data = self.ledger()
                require(not self.blocked(data) and not self.settings().get("paused", False)
                        and not ((self.state / "first-check.json").exists() and not data["current"]),
                        "switch blocked")
                require(pair(source) == pair(candidate) and self.allowed(data, candidate), "stale build")
                verify_image(candidate)
                data.update(ready=candidate, latest=candidate, ready_at=time.time())
                data["seen"].append(pair(candidate))
                store(self.file, data)
                self.event("ready", version=candidate)
                return "ready"

    def build(self):
        for path in sorted((self.state / "queue").glob("*.json"), key=lambda p: int(p.stem)):
            try:
                self.event(self.stage(read(path)), request=int(path.stem))
            except (OSError, ValueError, LookupError, TypeError, subprocess.SubprocessError) as error:
                self.event("build_failed", request=int(path.stem), reason=type(error).__name__,
                           code=getattr(error, "returncode", None))
                path.rename(self.state / "failed" / path.name)
            else:
                path.unlink()

    def automatic_ticket(self, candidate):
        return self.state / "requests" / f"automatic-{candidate['number']}"

    def observe(self):
        data = self.ledger()
        rooms = status()
        decision = {"idle": "would_release", "occupied": "would_skip", "unknown": "unknown"}[rooms]
        if self.blocked(data):
            decision = "paused"
        elif not data["ready"]:
            decision = "no_ready_version"
        elif self.automatic_ticket(data["ready"]).exists():
            decision = "manual_only"
        return {"current": data["current"], "ready": data["ready"], "rooms": rooms, "decision": decision,
                "blocked": self.blocked(data), "in_progress": data.get("in_progress"),
                "last": data.get("last"), "failed": data["failed"],
                "modes": {mode: self.enabled(mode) for mode in ("automatic", "ssh", "github")}}

    def adopt(self):
        with exclusive(self.lock):
            data = self.ledger()
            candidate = data["ready"]
            require(candidate and not self.blocked(data) and not data["current"], "not awaiting first adoption")
            require(not any(self.enabled(m) for m in ("automatic", "ssh", "github")), "disable switching first")
            require(read(self.state / "first-verified.json") == candidate, "missing verified first handoff")
            task = Cutover(self.root, self.state, candidate, candidate)
            cid = task.active(candidate, "unless-stopped")
            task.ready(cid, candidate)
            task.schema(cid, candidate["migration"])
            require(task.healthy("app") and task.healthy("public"), "unhealthy first adoption")
            (self.state / "managed").touch(mode=0o600)
            data.update(current=candidate, ready=None, finished=time.time(), last="adopted")
            store(self.file, data)
            self.event("adopted", version=candidate)
            return "adopted"

    def switch(self, mode, *, issued, run=None, dry=False, expected=None):
        require(mode in ("automatic", "ssh", "github"), "invalid request")
        forced = mode != "automatic"
        if mode == "github":
            require(run and issued == timestamp(run["created_at"]), "missing request")
        with exclusive(self.lock):
            data = self.ledger()
            if self.blocked(data) or not (self.state / "managed").is_file():
                return "paused"
            if not dry and not self.enabled(mode):
                return "disabled"
            current, candidate = data["current"], data["ready"]
            if expected is not None and candidate != expected:
                return "superseded"

            def guard():
                if not dry and not self.enabled(mode):
                    return False
                if mode == "github":
                    try:
                        if issued <= (self.config / "policy.json").stat().st_mtime:
                            return False
                        if run["head_sha"] != self.api.head(MAIN):
                            return False
                    except (OSError, ValueError, KeyError, TypeError):
                        return False
                return not forced or 0 <= time.time() - issued <= TTL

            if dry and not guard():
                return "expired_or_denied"
            if not current or not candidate or issued < max(data.get("finished", 0), data.get("ready_at", 0)):
                return "authorized_no_candidate" if dry else "no_ready_version"
            if not forced:
                rooms = status()
                if rooms != "idle":
                    result = f"skipped_{rooms}"
                    if not dry:
                        self.event(result, mode=mode, number=candidate["number"])
                    return result
            try:
                self.api.merged(MAIN, candidate["main"])
                self.api.merged(COMMUNITY, candidate["community"])
            except (OSError, ValueError, KeyError, TypeError):
                return "unverified_source"
            if not dry and not guard():
                return "expired_or_denied"
            if dry:
                return "would_release"
            require(candidate == data["latest"] and pair(candidate) not in data["failed"], "stale version")
            validate(current)
            verify_image(candidate)
            verify_image(current)
            operation = {"mode": mode, "number": candidate["number"], "time": time.time(),
                         "request": run["id"] if run else None}
            data["in_progress"] = operation
            store(self.file, data)
            result = execute(self.root, self.state, current, candidate, force=forced, guard=guard)
            if result == "waiting":
                # The executor found a room during preflight or admission.
                result = "skipped_occupied"
            require(result in {"deployed", "skipped_occupied", "expired", "rolled_back", "rejected", "maintenance"},
                    "ambiguous release result")
            if result == "deployed":
                data.update(previous=current, current=candidate, ready=None)
            elif result in {"rolled_back", "rejected", "maintenance"}:
                data["failed"].append(pair(candidate))
                data["ready"] = None
            if result != "maintenance":
                del data["in_progress"]
            data.update(last=result, finished=time.time())
            store(self.file, data)
            self.event(result, **operation)
            return result

    def automatic(self):
        if not self.enabled("automatic") or not (self.state / "managed").is_file():
            return "disabled"
        candidate = self.ledger()["ready"]
        if not candidate:
            return "inactive"
        # Claim once before taking the nonblocking lock. Policy, ledger and boot
        # events can wake this service again while the same build is still ready.
        validate(candidate)
        ticket = self.automatic_ticket(candidate)
        try:
            ticket.touch(mode=0o600, exist_ok=False)
        except FileExistsError:
            return "already_attempted"
        sync_parent(ticket)
        try:
            return self.switch("automatic", issued=time.time(), expected=candidate)
        except BlockingIOError:
            self.event("skipped_busy", mode="automatic", number=candidate["number"])
            return "skipped_busy"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["status", "ingest", "build", "adopt", "automatic", "force", "deploy"])
    parser.add_argument("--confirm-disconnect", action="store_true", help="立即发布会中断在线玩家的连接")
    parser.add_argument("--dry-run", action="store_true", help="Check a manual request without switching")
    args = parser.parse_args()
    require(os.geteuid() == 0, "sudo required")
    os.umask(0o077)
    for path in [STATE, STATE / "requests", STATE / "queue", STATE / "failed"]:
        path.mkdir(mode=0o700, parents=True, exist_ok=True)
    manager = Manager(Github())
    require(not args.dry_run or args.action in {"force", "deploy"}, "dry-run requires force or deploy")
    if args.action == "status":
        print(json.dumps(manager.observe(), indent=2))
        return
    if args.action in {"force", "deploy"}:
        require(args.action != "force" or args.confirm_disconnect, "explicit disconnect confirmation required")
        result = manager.switch("ssh" if args.action == "force" else "automatic",
                                issued=time.time(), dry=args.dry_run)
    else:
        result = getattr(manager, args.action)()
    if result:
        print(result)
    if result in {"maintenance", "rolled_back", "rejected", "expired", "expired_or_denied", "unverified_source"}:
        sys.exit(1)


if __name__ == "__main__":
    try:
        main()
    except BlockingIOError:
        sys.exit("busy")
    except Rejected as error:
        sys.exit(str(error))
    except HTTPError as error:
        sys.exit(f"GitHub returned HTTP {error.code}")
