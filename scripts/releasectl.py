"""Host-only pull, observation and single-use deployment requests. Run as a module."""
from __future__ import annotations

import argparse
import fcntl
import json
import os
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError

from scripts.release_executor import LOCK, STATE, Cutover, execute, write_record
from scripts.release_pull import CONFIG, pull, verify_image
from scripts.release_source import (
    BUILD, COMMUNITY, FORCE, MAIN, ROOT, TTL, Github, Rejected, require, timestamp, validate,
)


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
def exclusive(lock):
    with os.fdopen(os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), "a") as file:
        fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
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

    def fetch(self):
        # Downloads cannot occupy the production switch lock or defer force requests.
        with exclusive(self.state / "fetch.lock"):
            if self.settings().get("paused", False):
                return "paused"
            history = self.state / "fetch.json"
            attempts = read(history, {})
            for run in self.api.runs(BUILD):
                ident = str(int(run["id"]))
                item = attempts.get(ident, {})
                if item.get("done") or item.get("next", 0) > time.time():
                    continue
                try:
                    record = self.api.candidate(run, self.settings().get("app_login"))
                    snapshot = self.ledger()
                    if self.allowed(snapshot, record):
                        stats = pull(record)
                        with exclusive(self.lock):
                            data = self.ledger()
                            if (self.state / "first-check.json").exists() and not data["current"]:
                                return "paused"
                            if data.get("latest") != snapshot.get("latest"):
                                return "busy"
                            if not self.blocked(data):
                                data.update(ready=record, latest=record, ready_at=time.time())
                                data["seen"].append(pair(record))
                                store(self.file, data)
                                self.event("ready", run=ident, version=record, retries=item.get("count", 0), **stats)
                                attempts[ident] = {"done": True}
                                store(history, attempts)
                                return "ready"
                            if self.blocked(data):
                                return "paused"
                    self.event("duplicate_or_older", run=ident)
                    attempts[ident] = {"done": True}
                except Rejected as error:
                    self.event("rejected", run=ident, reason=str(error))
                    attempts[ident] = {"next": time.time() + 600}
                except BlockingIOError:
                    return "busy"
                except (OSError, KeyError, ValueError, TypeError, subprocess.SubprocessError) as error:
                    count = item.get("count", 0) + 1
                    attempts[ident] = {"count": count, "next": time.time() + min(3600, 60 * 2 ** min(count, 6))}
                    self.event("unavailable", run=ident, reason=type(error).__name__,
                               code=getattr(error, "code", None), retries=count)
                store(history, attempts)
            return "unchanged"

    def observe(self):
        data = self.ledger()
        rooms = status()
        decision = {"idle": "would_release", "occupied": "waiting", "unknown": "unknown"}[rooms]
        if self.blocked(data):
            decision = "paused"
        elif not data["ready"]:
            decision = "no_ready_version"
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

    def switch(self, mode, *, issued, run=None, dry=False):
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

            def guard():
                if not dry and not self.enabled(mode):
                    return False
                if mode == "github":
                    try:
                        if issued <= (self.config / "policy.json").stat().st_mtime:
                            return False
                        self.api.force(run, time.time())
                    except (OSError, ValueError, KeyError, TypeError):
                        return False
                return not forced or 0 <= time.time() - issued <= TTL

            if dry and not guard():
                return "expired_or_denied"
            if not current or not candidate or issued < max(data.get("finished", 0), data.get("ready_at", 0)):
                return "authorized_no_candidate" if dry else "no_ready_version"
            if not forced and status() != "idle":
                return "waiting"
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
            require(result in {"deployed", "waiting", "expired", "rolled_back", "rejected", "maintenance"},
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

    def poll_force(self, *, dry=False):
        for run in self.api.runs(FORCE):
            issued = timestamp(run["created_at"])
            if not 0 <= time.time() - issued <= TTL:
                continue
            # Claim even denied, disabled, busy and empty-queue requests. O_EXCL
            # prevents overlapping timers from ever using this request twice.
            request_id = int(run["id"])
            ticket = self.state / "requests" / str(request_id)
            try:
                with ticket.open("x") as file:
                    file.write(str(issued))
                    file.flush()
                    os.fsync(file.fileno())
            except FileExistsError:
                continue
            try:
                outcome = self.switch("github", issued=issued, run=run, dry=dry)
            except BlockingIOError:
                outcome = "busy"
            except (OSError, ValueError, KeyError, TypeError):
                outcome = "denied"
            self.event(outcome, request=request_id, actor=run["actor"]["login"],
                       delay=time.time() - issued)
        return "polled"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["status", "fetch", "adopt", "automatic", "force", "requests"])
    parser.add_argument("--confirm-disconnect", action="store_true", help="立即发布会中断在线玩家的连接")
    parser.add_argument("--dry-run", action="store_true", help="Verify authorization only, consuming requests")
    args = parser.parse_args()
    require(os.geteuid() == 0, "sudo required")
    os.umask(0o077)
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    (STATE / "requests").mkdir(mode=0o700, exist_ok=True)
    api = None
    if args.action in {"fetch", "requests", "force", "automatic"}:
        token = CONFIG / "github.token"
        require(token.stat().st_uid == 0 and token.stat().st_mode & 0o077 == 0, "private root token required")
        api = Github(token.read_text().strip())
    manager = Manager(api)
    if args.action == "status":
        print(json.dumps(manager.observe(), indent=2))
        return
    if args.action == "requests":
        result = manager.poll_force(dry=args.dry_run)
    elif args.action in {"force", "automatic"}:
        require(args.action != "force" or args.confirm_disconnect, "explicit disconnect confirmation required")
        result = manager.switch("ssh" if args.action == "force" else "automatic",
                                issued=time.time(), dry=args.dry_run)
    else:
        require(not args.dry_run, "dry-run is only for requests or switching")
        result = manager.adopt() if args.action == "adopt" else manager.fetch()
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
