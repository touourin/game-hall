"""Exercise release admission, sealed writes and handoff without production data."""

import asyncio
import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from io import StringIO
from pathlib import Path
from unittest.mock import AsyncMock, Mock

import httpx
import pytest

from backend.app import main, realtime, release_control
from backend.app.arcade.realtime import ArcadeRealtime
from backend.app.release_control import BUSY, PAUSED
from backend.app.room_state import ACTIVE, RedisRoomStateStore, encode_meta, read_fields, room_field
from backend.tests.room_transport import MemoryRooms
from backend.tests.test_room_membership import MembershipServer


class Transport(MemoryRooms):
    local = 1
    waits = 0

    @asynccontextmanager
    async def pipeline(self, *, transaction):
        assert not transaction
        commands = []

        class Pipeline:
            def eval(pipe, *args):
                commands.append(args)

            def execute_command(pipe, *args):
                commands.append(args)

            async def execute(pipe):
                commit, wait = commands
                assert wait == ("WAITAOF", 1, 0, 1500)
                result = await self.eval(*commit)
                self.waits += 1
                return result, (self.local, 0)

        yield Pipeline()

    async def aclose(self):
        pass


async def runtime(monkeypatch, transport=None):
    rt = ArcadeRealtime()
    db = RedisRoomStateStore(None)
    db.client = transport or Transport()
    rt.release.store = db
    monkeypatch.setattr(realtime, "arcade_realtime", rt)
    monkeypatch.setattr(realtime, "room_state_store", db)
    monkeypatch.setattr(main, "arcade_realtime", rt)
    monkeypatch.setattr(main, "room_state_store", db)
    await realtime.restore_room_state()
    return rt, db.client


async def test_idle_lobby_unchanged_manifest_and_two_releases(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    rt.account_sids["lobby"] = {"browser", "mobile"}
    assert rt.release.status()["idle"]
    start = await rt.release.command("prepare", {})
    assert start["receipt"]["rooms"] == 0 and start["receipt"]["generation"] == 1
    assert transport.waits == 1 and transport.writes == [(set(), set())]
    assert not rt.release.running
    with pytest.raises(RuntimeError, match="disabled"):
        await realtime.persist_room_state()
    assert (await rt.release.command("resume", {}))["ok"]
    assert rt.release.status()["idle"]
    seal = (await rt.release.command("prepare", {}))["receipt"]
    assert seal["nonce"] != start["receipt"]["nonce"] and seal["generation"] == 3
    candidate, _ = await runtime(monkeypatch, transport)
    assert candidate.release.phase == "restoring" and not candidate.release.status()["ready"]
    assert transport.waits == 3
    result = await candidate.release.command("verify", seal)
    assert result["ok"] and candidate.release.running and not transport.seal
    assert transport.waits == 4 and result["receipt"]["generation"] == 4


async def test_last_accepted_request_races_a_regular_release(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    rt.bind(MembershipServer())
    ready, finish = asyncio.Event(), asyncio.Event()

    async def delay(*args):
        ready.set()
        await finish.wait()
        return True

    monkeypatch.setattr(rt, "_session_is_current", delay)
    first = asyncio.create_task(rt.sio.handlers["arcade:create"]("a", {"game_key": "gomoku"}))
    await ready.wait()
    assert not rt.release.status()["idle"]
    switch = asyncio.create_task(rt.release.command("prepare", {}))
    await asyncio.sleep(0)
    assert not switch.done() and rt.release.phase == "draining"
    assert await rt.sio.handlers["arcade:create"]("b", {"game_key": "gomoku"}) == PAUSED
    assert await rt.sio.handlers["arcade:join"]("b", {}) == PAUSED
    assert await rt.sio.handlers["arcade:watch"]("b", {}) == PAUSED
    assert await rt.sio.handlers["arcade:input"]("b", {}) == PAUSED
    assert await realtime.connect("new", {}, {}) is False
    finish.set()
    assert (await first)["ok"]
    assert await switch == BUSY
    assert rt.release.running and len(rt.rooms.rooms) == 1 and not transport.writes


async def test_paused_http_writes_are_retryable_and_reads_do_not_count(monkeypatch):
    rt, _ = await runtime(monkeypatch)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=main.api), base_url="http://test") as client:
        assert (await client.get("/api/auth/capabilities")).status_code == 200
        assert rt.release.status()["idle"]
        assert (await rt.release.command("prepare", {}))["ok"]
        for method, path in (("POST", "/api/auth/login"), ("PATCH", "/api/friends/preferences"),
                             ("PUT", "/api/auth/me/avatar"), ("DELETE", "/api/anything")):
            result = await client.request(method, path)
            assert result.status_code == 503 and result.json() == PAUSED
            assert result.headers["retry-after"] == "2"
        assert (await client.get("/api/health")).status_code == 503


async def test_drains_active_http_write_and_drivers_without_cancelling(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    wait = asyncio.Event()
    finished = []

    async def work():
        await wait.wait()
        finished.append(True)

    async def handle(_request):
        await work()
        return main.Response(status_code=200)

    req = main.Request({"type": "http", "method": "POST", "path": "/api/write", "headers": []})
    http = asyncio.create_task(main.log_http_request(req, handle))
    rt.bot_tasks["bot"] = asyncio.create_task(work())
    rt.realtime_tasks["sim"] = asyncio.create_task(work())
    await asyncio.sleep(0)
    freeze = asyncio.create_task(rt.release.command("force", {}))
    await asyncio.sleep(0)
    assert not freeze.done() and not transport.writes
    assert not (await rt.release.command("prepare", {}))["ok"]
    wait.set()
    await http
    assert (await freeze)["ok"] and len(finished) == 3 and transport.waits == 1


async def test_timeout_never_cancels_the_only_writer(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    monkeypatch.setattr(release_control, "DRAIN_SECONDS", 0.01)
    done = asyncio.Event()
    task = rt.realtime_tasks["slow"] = asyncio.create_task(done.wait())
    assert not (await rt.release.command("force", {}))["ok"]
    assert not task.done() and not transport.writes and rt.release.phase == "failed"
    done.set()
    await task


async def test_private_seats_waiting_room_spectators_and_offline_reservations(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    rt.spectator_sids[("hidden", "player")].add("socket")
    assert await rt.release.command("prepare", {}) == BUSY
    rt.spectator_sids.clear()
    room, host, _ = rt.rooms.create_room("gomoku", "host", "hidden")
    room.listed = False
    host.ready = True
    assert not rt.lobby_view()
    assert await rt.release.command("prepare", {}) == BUSY
    assert host.ready and host.connected
    host.connected = False
    rt.rooms.update_presence(room)
    deadline = rt.rooms.offline_expires_at(room)
    assert await rt.release.command("prepare", {}) == BUSY
    assert rt.rooms.offline_expires_at(room) == deadline and not transport.writes
    rt.rooms.rooms.clear()
    assert await rt.release.command("prepare", {}) == BUSY


@pytest.mark.parametrize("game,phase,minutes", [
    ("avalon", "lobby", 3), ("gomoku", "playing", 10),
    ("hanoi", "playing", 30), ("gomoku", "finished", 1),
])
async def test_force_keeps_deadlines_and_only_natural_expiry_removes_seats(monkeypatch, game, phase, minutes):
    rt, transport = await runtime(monkeypatch)
    sockets = [Mock(close=AsyncMock(), upgraded=True), Mock(close=AsyncMock(), upgraded=False)]
    rt.sio = Mock()
    rt.sio.eio.sockets = dict(enumerate(sockets))
    earlier = datetime.now(timezone.utc) - timedelta(seconds=10)
    rooms = []
    for i in range(3):
        room, player, _ = rt.rooms.create_room(game, "seat", f"account-{i}")
        rooms.append(room)
        room.phase = phase
        if i:
            player.connected = False
            rt.rooms.update_presence(room, now=earlier - timedelta(minutes=minutes if i == 2 else 0))
    before = datetime.now(timezone.utc)
    receipt = (await rt.release.command("force", {}))["receipt"]
    assert receipt["rooms"] == receipt["seats"] == 3
    for socket in sockets:
        socket.close.assert_awaited_once_with(wait=False)
    assert before <= rooms[0].all_humans_offline_since <= datetime.now(timezone.utc)
    assert rt.rooms.offline_expires_at(rooms[1]) == earlier + timedelta(minutes=minutes)
    assert not rt._can_run(rooms[0])
    staged = transport.fields.copy()
    await realtime.disconnect("late", "connection closed")
    candidate, _ = await runtime(monkeypatch, transport)
    assert transport.fields == staged and transport.waits == 1
    assert not candidate.release.running
    result = await candidate.release.command("verify", receipt)
    assert result["ok"] and result["expired"] == 1
    assert result["receipt"]["rooms"] == result["receipt"]["seats"] == 2
    reverse = (await candidate.release.command("force", {}))["receipt"]
    assert reverse["room_hash"] == result["receipt"]["room_hash"]
    assert reverse["generation"] == result["receipt"]["generation"] + 1
    assert candidate.rooms.active_room_for_account("account-2") is None
    restored, _ = candidate.rooms.active_room_for_account("account-1")
    assert candidate.rooms.offline_expires_at(restored) == earlier + timedelta(minutes=minutes)


async def test_force_and_restore_all_playable_engines(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    rt.engines["deepwild"].saves = Mock()
    games = {}
    for key, engine in rt.engines.items():
        room, host, token = rt.rooms.create_room(key, "host", key)
        for index in range(1, engine.min_players):
            rt.rooms.join_room(room.code, key, f"player{index}", f"{key}-{index}")
        rt.rooms.start(room, host.id)
        games[key] = (room.code, room.operation_id, host.id, token, room.round_number)
    seal = await rt.release.command("force", {})
    assert seal["ok"]
    candidate, _ = await runtime(monkeypatch, transport)
    result = await candidate.release.command("verify", seal["receipt"])
    assert result["ok"] and not result["expired"]
    for key, (code, game_id, host_id, token, round_no) in games.items():
        room, player = candidate.rooms.active_room_for_account(key)
        assert (room.code, room.operation_id, player.id, room.round_number) == (code, game_id, host_id, round_no)
        candidate.rooms.resume(code, token, key)


@pytest.mark.parametrize("failure", ["aof", "unreadable", "save", "match", "connection"])
async def test_failure_never_authorizes_a_stop(monkeypatch, failure):
    rt, transport = await runtime(monkeypatch)
    room, player, _ = rt.rooms.create_room("deepwild", "one", "one")
    if failure == "aof":
        transport.local = 0
    elif failure == "unreadable":
        transport.failure = TimeoutError()
    elif failure == "save":
        rt.engines["deepwild"].checkpoint_async = AsyncMock(side_effect=ConnectionError())
    elif failure == "match":
        room.phase, room.winner = "finished", "draw"
        rt._persist_match = AsyncMock()
    else:
        transport.eval = AsyncMock(side_effect=ConnectionError())
    assert not (await rt.release.command("force", {}))["ok"]
    assert rt.release.phase == "failed" and rt.rooms.active_room_for_account("one") == (room, player)
    assert not (await rt.release.command("resume", {}))["ok"]


@pytest.mark.parametrize("damaged", ["receipt", "progress", "seal", "redis"])
async def test_changed_receipt_or_restored_progress_prevents_reopening(monkeypatch, damaged):
    rt, transport = await runtime(monkeypatch)
    room, _, _ = rt.rooms.create_room("hanoi", "host", "one")
    seal = (await rt.release.command("force", {}))["receipt"]
    candidate, _ = await runtime(monkeypatch, transport)
    if damaged == "receipt":
        seal["nonce"] = "different"
    elif damaged == "progress":
        candidate.rooms.rooms[room.code].round_number += 1
    elif damaged == "seal":
        transport.seal = encode_meta({**seal, "generation": 0})
    else:
        transport.fields[room_field(room.code)] = b"changed"
    before = transport.fields.copy()
    assert not (await candidate.release.command("verify", seal))["ok"]
    assert not candidate.release.running and transport.fields == before and transport.waits == 1


async def test_late_writer_and_seal_corruption_rejected(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    stale = RedisRoomStateStore(None)
    stale.client = transport
    await stale.load()
    stale.ready = True
    await rt.release.command("prepare", {})
    with pytest.raises(RuntimeError, match="generation"):
        await stale.save({"arcade": {}}, handoff="late")
    transport.fields[ACTIVE] = encode_meta({**json.loads(transport.fields[ACTIVE]), "generation": 100})
    with pytest.raises(RuntimeError, match="seal"):
        await runtime(monkeypatch, transport)


async def test_local_control_is_opt_in_private_and_exclusive(tmp_path, monkeypatch):
    monkeypatch.delenv("GAME_HALL_RELEASE_CONTROL", raising=False)
    monkeypatch.chdir(tmp_path)
    path = Path("private/release.sock")
    monkeypatch.setenv("GAME_HALL_RELEASE_DIR", "private")
    rt = ArcadeRealtime()
    db = RedisRoomStateStore(None)
    db.client = Transport()
    rt.release.start(tmp_path, db)
    await rt.release.listen()
    assert not path.exists()
    monkeypatch.setenv("GAME_HALL_RELEASE_CONTROL", "1")
    rt.release.start(tmp_path, db)
    try:
        with pytest.raises(BlockingIOError):
            release_control.writer_lock(tmp_path)
        await db.load()
        db.ready = True
        await rt.release.listen()
        assert path.stat().st_mode & 0o777 == 0o600 and path.parent.stat().st_mode & 0o777 == 0o700
        assert (await release_control.request("status"))["ready"]
        monkeypatch.setattr("sys.stdin", StringIO("{}"))
        result = await release_control.request("prepare")
        assert result["ok"] and not (await release_control.request("status"))["ready"]
        assert read_fields(db.client.fields)[2] == {}
    finally:
        await rt.release.close()
    assert not path.exists()
    os.close(release_control.writer_lock(tmp_path))


async def test_lobby_reads_can_drain_but_never_prevent_admission(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    with rt.release.operation(background=True):
        assert rt.release.status()["idle"]
        attempt = asyncio.create_task(rt.release.command("prepare", {}))
        await asyncio.sleep(0)
        assert not attempt.done() and not transport.writes
    assert (await attempt)["ok"]


async def test_clean_shutdown_after_prepare_does_not_write_another_generation(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("GAME_HALL_RELEASE_CONTROL", "1")
    monkeypatch.setenv("GAME_HALL_RELEASE_DIR", "ctl")
    rt, transport = await runtime(monkeypatch)
    monkeypatch.setattr(main, "configure_logging", lambda: tmp_path)
    monkeypatch.setattr(main, "account_store", Mock())
    monkeypatch.setattr(main, "DeepwildSaves", Mock())
    monkeypatch.setattr(main, "warm_game_engines", AsyncMock())
    monkeypatch.setattr(main, "close_game_engines", AsyncMock())
    async with main.lifespan(main.api):
        assert (await rt.release.command("prepare", {}))["ok"]
        marker = transport.fields[ACTIVE]
    assert len(transport.writes) == 1 and transport.fields[ACTIVE] == marker
    assert not Path("ctl").exists()


async def test_disabled_control_does_not_rewrite_a_sealed_hall(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    assert (await rt.release.command("prepare", {}))["ok"]
    other = ArcadeRealtime()
    db = RedisRoomStateStore(None)
    db.client = transport
    monkeypatch.setattr(realtime, "arcade_realtime", other)
    monkeypatch.setattr(realtime, "room_state_store", db)
    with pytest.raises(RuntimeError, match="requires release control"):
        await realtime.restore_room_state()
    assert not db.ready and transport.waits == 1


async def test_missing_receipt_refuses_data_even_after_a_clean_load(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    rt.rooms.create_room("gomoku", "host", "a")
    await rt.release.command("force", {})
    candidate, _ = await runtime(monkeypatch, transport)
    assert not (await candidate.release.command("verify", {}))["ok"]
    assert not candidate.release.running and transport.waits == 1


async def test_recovery_rejects_a_changed_sql_checkpoint(monkeypatch):
    rt, transport = await runtime(monkeypatch)
    engine = rt.engines["deepwild"]
    engine.saves = Mock()
    room, host, _ = rt.rooms.create_room("deepwild", "one", "a")
    rt.rooms.join_room(room.code, "deepwild", "two", "b")
    rt.rooms.start(room, host.id)
    progress = room.state.progress
    progress.summary = {"day": 4, "planet": 0, "crew": 4}
    progress.saved_tick = room.state.tick = 33
    progress.version = 2
    room.state.packet = "durable"
    engine.saves.get.return_value = {"version": 2, "members": ["a", "b"], "packet": "durable"}
    seal = (await rt.release.command("force", {}))["receipt"]
    candidate, _ = await runtime(monkeypatch, transport)
    candidate.engines["deepwild"].saves = engine.saves
    engine.saves.get.return_value["packet"] = "unexpected"
    assert not (await candidate.release.command("verify", seal))["ok"]
    assert not candidate.release.running and transport.waits == 1


async def test_active_persistent_game_blocks_release_but_saved_progress_does_not(monkeypatch):
    from backend.app.arcade.persistent import Presence

    rt, _ = await runtime(monkeypatch)
    rt.persistent.connections["open"] = Presence("plugin-office", "player", "office")
    assert not rt.release.status()["idle"]
    assert await rt.release.command("prepare", {}) == BUSY
    rt.persistent.connections.clear()
    with rt.release.operation() as admitted:
        assert admitted and not rt.release.status()["idle"]
    assert rt.release.status()["idle"]
    assert (await rt.release.command("prepare", {}))["receipt"]["rooms"] == 0
