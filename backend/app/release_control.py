"""Local, single-writer handoff between two versions of the hall."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import secrets
import stat
import sys
from contextlib import contextmanager, redirect_stdout, suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING

from redis.asyncio import Redis

from .db_async import run_db
from .infrastructure import redis_url
from .room_state import RedisRoomStateStore, encode_meta, encode_room, read_release

if TYPE_CHECKING:
    from .arcade.realtime import ArcadeRealtime

logger = logging.getLogger(__name__)
BUSY = {"ok": False, "reason": "busy"}
PAUSED = {
    "ok": False, "errorCode": "RELEASE_PAUSED", "retryable": True,
    "error": "服务正在更新，请稍后重试",
}
DRAIN_SECONDS = 30


def enabled() -> bool:
    return os.environ.get("GAME_HALL_RELEASE_CONTROL") == "1"


def control_path() -> Path:
    directory = Path(os.environ.get("GAME_HALL_RELEASE_DIR", f"/tmp/game-hall-{os.getuid()}"))
    return directory / "release.sock"


def writer_lock(log_dir: Path) -> int:
    # Every production app mounts the same directory. A process exit releases
    # the lock, even after a crash. The release seal survives an app restart.
    import fcntl

    fd = os.open(log_dir, os.O_RDONLY | os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BaseException:
        os.close(fd)
        raise
    return fd


async def check_stopped(expected: dict) -> dict:
    """Read back the sealed generation without starting an application."""
    url = redis_url()
    if not url:
        raise RuntimeError("Redis is required")
    # Register plugin module names before deserializing their trusted room data.
    from .games.registry import GAME_REGISTRY

    fd = writer_lock(Path(os.environ["LOG_DIR"]))
    try:
        async with Redis.from_url(url, socket_connect_timeout=2, socket_timeout=10) as client:
            actual, rooms = await read_release(client)
            if any(GAME_REGISTRY.get(r.game_key) is None for r in rooms.values()):
                raise RuntimeError("Unknown game in release")
            if expected:
                if not actual["nonce"] or expected != actual:
                    raise RuntimeError("Unexpected stopped generation")
            elif rooms or actual["nonce"]:
                raise RuntimeError("First adoption requires an empty, unsealed hall")
            return {"ok": True, "receipt": actual}
    finally:
        os.close(fd)


class ReleaseControl:
    """All admission checks and state transitions run on one ASGI event loop."""

    def __init__(self, runtime: ArcadeRealtime):
        self.runtime = runtime
        self.phase = "running"
        self.inflight = 0
        self.writes = 0
        self.quiet = asyncio.Event()
        self.quiet.set()
        self.store: RedisRoomStateStore | None = None
        self.fd: int | None = None
        self.server: asyncio.Server | None = None
        self.socket_path: Path | None = None
        self.created_dir = False
        self.lock = asyncio.Lock()

    @property
    def running(self) -> bool:
        return self.phase == "running" and (self.store is None or self.store.ready)

    @contextmanager
    def operation(self, *, disconnect: bool = False, background: bool = False):
        if self.store is None:
            yield True
            return
        if not self.running and not (disconnect and self.phase == "draining"):
            yield False
            return
        self.inflight += 1
        if not background:
            self.writes += 1
        self.quiet.clear()
        try:
            yield True
        finally:
            self.inflight -= 1
            if not background:
                self.writes -= 1
            if not self.inflight:
                self.quiet.set()

    def _occupied(self) -> bool:
        rt = self.runtime
        return bool(
            rt.persistent.connections or rt.rooms.rooms or rt.rooms.has_seats or rt.spectators or rt.watched_rooms
            or any(rt.active_sids.values()) or any(rt.spectator_sids.values())
        )

    def status(self) -> dict:
        from .games.registry import PLUGIN_GAME_REGISTRATIONS

        return {
            "ok": True, "phase": self.phase, "ready": self.running,
            "idle": self.running and not self.writes and not self._occupied(),
            "plugins": sorted(r.key for r in PLUGIN_GAME_REGISTRATIONS
                              if r.key in self.runtime.engines or r.key in self.runtime.persistent.engines),
        }

    def start(self, log_dir: Path, store: RedisRoomStateStore) -> None:
        if not enabled():
            return
        if store.client is None:
            raise RuntimeError("Release control requires Redis")
        self.fd = writer_lock(log_dir)
        self.store = store

    async def listen(self) -> None:
        if self.store is None:
            return
        path = control_path()
        try:
            path.parent.mkdir(mode=0o700)
            self.created_dir = True
        except FileExistsError:
            info = path.parent.lstat()
            if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
                raise PermissionError("Release control directory must be private")
        self.socket_path = path
        self.server = await asyncio.start_unix_server(self._handle, path=path, limit=4096)
        path.chmod(0o600)

    async def close(self) -> None:
        if self.server is not None:
            self.server.close()
            await self.server.wait_closed()
            self.server = None
            self.socket_path.unlink(missing_ok=True)
        if self.created_dir:
            with suppress(OSError):
                self.socket_path.parent.rmdir()
            self.created_dir = False
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None
        self.store = None

    async def _handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            request = json.loads(await asyncio.wait_for(reader.readline(), timeout=5))
            reply = await self.command(request["action"], request["receipt"])
        except Exception:
            reply = {"ok": False, "reason": "invalid_request"}
        try:
            writer.write(encode_meta(reply) + b"\n")
            await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()

    async def command(self, action: str, receipt: dict) -> dict:
        if self.store is None or not isinstance(receipt, dict):
            return {"ok": False, "reason": "unavailable"}
        if action == "status":
            return self.status()
        if self.lock.locked():
            return {"ok": False, "reason": "transition_in_progress"}
        async with self.lock:
            try:
                if action in {"prepare", "force"} and self.running and not receipt:
                    return await self._prepare(force=action == "force")
                if action == "resume" and self.phase == "sealed":
                    return await self._accept(json.loads(self.store.seal))
                if action == "verify" and self.phase in {"restoring", "running"}:
                    return await self._accept(receipt)
                return {"ok": False, "reason": "invalid_transition"}
            except Exception as exc:
                self.phase = "failed"
                # Driver exceptions can contain serialized room data or SQL parameters.
                logger.error(
                    "Release handoff failed during %s (%s)", action, type(exc).__name__,
                    extra={"event": "release.failed"},
                )
                return {"ok": False, "reason": "handoff_failed"}

    async def _drain(self) -> None:
        # Never cancel an accepted write or an in-progress simulation on timeout.
        async with asyncio.timeout(DRAIN_SECONDS):
            while True:
                await self.quiet.wait()
                tasks = {
                    task for task in (*self.runtime.bot_tasks.values(), *self.runtime.realtime_tasks.values())
                    if not task.done()
                }
                if not tasks and self.inflight == 0:
                    return
                if tasks:
                    await asyncio.wait(tasks)

    async def _prepare(self, *, force: bool) -> dict:
        if not force and self._occupied():
            return BUSY
        self.phase = "draining"
        await self._drain()
        if not force and self._occupied():
            await self._reopen()
            return BUSY
        self.phase = "saving"
        self.runtime.rooms.validate_seats()
        if force:
            await self._detach()
        for room in self.runtime.rooms.rooms.values():
            if room.phase == "finished" and room.winner is not None and not room.recorded:
                await self.runtime._persist_match(room)
                if not room.recorded:
                    raise RuntimeError("Match persistence is not confirmed")
            if room.game_key == "deepwild":
                await self.runtime.engines["deepwild"].checkpoint_async(room, required=True)
        await self._check_saves()
        receipt = await self.store.save({"arcade": self.runtime.rooms.rooms}, handoff=secrets.token_hex(16))
        await self._validate(receipt, prune=False)
        self.phase = "sealed"
        return {"ok": True, "receipt": receipt}

    async def _detach(self) -> None:
        rt = self.runtime
        # Once admission and all drivers are stopped, detach every room at the
        # same instant. Existing offline deadlines must survive the handoff.
        now = datetime.now(timezone.utc)
        for room in rt.rooms.rooms.values():
            if room.has_online_humans or room.all_humans_offline_since is None:
                for player in room.human_players:
                    player.connected = False
                room.reset_lobby_consent()
                rt.rooms.update_presence(room, now=now)
            if room.game_key == "pixel_push":
                rt.engines[room.game_key].repair_restored_room(room)
        rt.persistent.connections.clear()
        rt.active_sids.clear()
        rt.spectator_sids.clear()
        rt.spectators.clear()
        rt.watched_rooms.clear()
        rt.watch_target_locks.clear()
        rt.spectator_frame_times.clear()
        rt.account_sids.clear()
        rt.sid_accounts.clear()
        # Close the transport, not the Socket.IO namespace. Clients can reconnect
        # and a long-polling client need not poll again for closure to complete.
        if rt.sio is not None:
            sockets = list(rt.sio.eio.sockets.values())
            await asyncio.gather(*(socket.close(wait=False) for socket in sockets))
            # The WebSocket writer also needs its end-of-stream sentinel.
            # Unlike polling, the JS WebSocket transport ignores a CLOSE packet.
            for socket in sockets:
                if socket.upgraded:
                    socket.queue.put_nowait(None)

    async def _check_saves(self) -> None:
        if self.runtime.persistent.engines and os.environ.get("DATABASE_URL"):
            await run_db(self.runtime.persistent.check_saves)
        engine = self.runtime.engines["deepwild"]
        for room in self.runtime.rooms.rooms.values():
            if room.game_key != "deepwild" or room.phase != "playing":
                continue
            progress = room.state.progress
            if progress is None:
                raise RuntimeError("Missing expedition progress")
            if not progress.summary:
                continue
            record = await run_db(engine.saves.get, progress.id, room.host.account_id)
            if (not record or record["version"] != progress.version
                    or record["members"] != progress.members or record["packet"] != room.state.packet
                    or progress.saved_tick != room.state.tick or progress.error):
                raise RuntimeError("Expedition checkpoint mismatch")

    async def _validate(self, receipt: dict, *, prune: bool) -> None:
        actual, stored = await read_release(self.store.client)
        if actual != receipt:
            raise RuntimeError("Release receipt mismatch")
        manager = self.runtime.rooms
        now = datetime.now(timezone.utc)
        if prune:
            manager.validate_seats()
            manager.restore_rooms(manager.rooms, now=now)
        expected = {}
        for code, room in stored.items():
            deadline = manager.offline_expires_at(room)
            if deadline is None or not room.human_players:
                raise RuntimeError("Missing offline deadline or seat")
            if not prune or deadline > now:
                expected[code] = room
        if manager.rooms.keys() != expected.keys():
            raise RuntimeError("Unexplained room loss")
        for code, room in manager.rooms.items():
            # Pickle can change its memo table on the first round trip (e.g.
            # interned strings). Compare in the same domain as the live writer.
            payload = encode_room(room)
            if not self.store.matches(code, payload) and payload != encode_room(expected[code]):
                raise RuntimeError("Room changed across release")
        manager.validate_seats()

    async def _accept(self, receipt: dict) -> dict:
        if self.phase == "running":
            # First controlled deployment only. There was no previous writer
            # capable of producing a release seal.
            if self._occupied() or self.writes or self.store.seal or not self.running:
                return BUSY
            self.phase = "verifying"
            await self._drain()
            if not receipt:
                receipt, _ = await read_release(self.store.client)
            if receipt["nonce"] or receipt["rooms"]:
                raise RuntimeError("Missing previous release seal")
        elif self.store.seal != encode_meta(receipt):
            raise RuntimeError("Wrong handoff receipt")
        self.phase = "verifying"
        await self._validate(receipt, prune=True)
        await self._check_saves()
        current = await self.store.save({"arcade": self.runtime.rooms.rooms}, handoff="")
        actual, _ = await read_release(self.store.client)
        if current != actual:
            raise RuntimeError("Restored generation mismatch")
        await self._reopen()
        return {"ok": True, "receipt": current, "expired": receipt["rooms"] - current["rooms"]}

    async def _reopen(self) -> None:
        self.phase = "running"
        await self.runtime.resume_bot_turns()
        await self.runtime.resume_realtime_games()


async def request(action: str) -> dict:
    if not enabled():
        return {"ok": False, "reason": "disabled"}
    receipt = {} if action in {"status", "resume"} else json.loads(sys.stdin.read(4097))
    if not isinstance(receipt, dict):
        raise ValueError("Expected an object")
    if action == "check-stopped":
        return await check_stopped(receipt)
    reader, writer = await asyncio.open_unix_connection(control_path())
    try:
        writer.write(encode_meta({"action": action, "receipt": receipt}) + b"\n")
        await writer.drain()
        return json.loads(await asyncio.wait_for(reader.readline(), timeout=40))
    finally:
        writer.close()
        await writer.wait_closed()


if __name__ == "__main__":
    try:
        with redirect_stdout(sys.stderr):
            result = asyncio.run(request(sys.argv[1]))
    except Exception:
        result = {"ok": False, "reason": "unavailable"}
    print(encode_meta(result).decode())
    raise SystemExit(0 if result["ok"] else 1)
