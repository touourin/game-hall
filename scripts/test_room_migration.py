#!/usr/bin/env python3
"""Rehearse the room cutover against a disposable loopback-only Redis."""

from __future__ import annotations

import asyncio
import json
import os
import pickle
import subprocess
import sys
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import pytest
from redis.asyncio import Redis
from redis.exceptions import ConnectionError as RedisConnectionError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.app import realtime, room_migration
from backend.app.arcade.admission import visible_in_lobby
from backend.app.arcade.realtime import ArcadeRealtime
from backend.app.arcade.rooms import ArcadeRoomManager
from backend.app.games.avalon.models import Player, Room
from backend.app.room_migration import migrate, verify_fields
from backend.app.room_state import (
    ACTIVE, BATCH, ROOM_HASH, ROOM_STATE_KEY, RedisRoomStateStore,
    encode_snapshot, initialize_empty_hall, read_fields, room_field,
)

REVISIONS = ("a" * 40, "b" * 40)


@contextmanager
def disposable_redis():
    def docker(*args):
        return subprocess.check_output(["docker", *args], text=True).strip()

    container = docker(
        "run", "--rm", "--detach", "--publish", "127.0.0.1::6379",
        "--tmpfs", "/data:rw,size=128m", "redis:7.4-alpine",
        "redis-server", "--save", "", "--appendonly", "yes",
    )
    try:
        endpoint = docker("port", container, "6379/tcp")
        assert endpoint.startswith("127.0.0.1:")
        yield "redis://" + endpoint
    finally:
        docker("rm", "--force", "--volumes", container)


def fixtures(now):
    manager = ArcadeRoomManager(realtime.arcade_realtime.engines)
    for key, engine in manager.engines.items():
        room, host, _ = manager.create_room(key, "Host", key + "-host")
        for i in range(1, engine.min_players):
            manager.join_room(room.code, key, f"Player{i}", f"{key}-{i}")
        manager.start(room, host.id)
        if key == "gomoku":
            manager.act(room, room.players[0].id, "place", {"row": 7, "column": 7})
            assert room.undo_history
            for member in room.players:
                member.connected = False
            manager.update_presence(room, now=now - timedelta(minutes=8))
            offline = room
    private, _, _ = manager.create_room("deepwild", "Owner", "private", {"listed": False})
    public, _, _ = manager.create_room("go", "Other", "public")
    ended, host, _ = manager.create_room("hanoi", "Done", "done")
    manager.start(ended, host.id)
    ended.finish("draw", [], "synthetic")
    for key, phase, minutes in (
        ("gomoku", "lobby", 3), ("gomoku", "playing", 10),
        ("hanoi", "playing", 30), ("hanoi", "finished", 1),
    ):
        actor = "expired-" + key + phase
        room, host, _ = manager.create_room(key, "Expired", actor)
        if phase != "lobby":
            if key == "gomoku":
                manager.join_room(room.code, key, "Second", "expired-second")
            manager.start(room, host.id)
        if phase == "finished":
            room.finish("draw", [], "synthetic")
        for player in room.players:
            player.connected = False
        manager.update_presence(room, now=now - timedelta(minutes=minutes))
    legacy = Room("OLD1", "legacy", [Player("legacy", "Legacy", "old", 0, account_id="legacy")])
    data = {"version": 1, "arcade": manager.rooms, "avalon": {legacy.code: legacy}}
    return pickle.dumps(data), offline, public, private


async def exercise(url: str):
    now = datetime.now(timezone.utc)
    async with Redis.from_url(url + "/0") as client:
        for _ in range(50):
            try:
                if await client.ping():
                    break
            except RedisConnectionError:
                await asyncio.sleep(.1)
        assert await client.dbsize() == 0
        with patch.dict(os.environ, REDIS_URL=url + "/0"):
            await initialize_empty_hall()
            with pytest.raises(RuntimeError):
                await initialize_empty_hall()
        assert verify_fields(await client.hgetall(ROOM_HASH))["validNow"] == 0
    async with Redis.from_url(url + "/1") as client:
        assert await client.set(ROOM_STATE_KEY, encode_snapshot({}), nx=True)
        with patch.dict(os.environ, REDIS_URL=url + "/1"), pytest.raises(RuntimeError):
            await initialize_empty_hall()
        assert (await migrate(client, *REVISIONS))["migrated"] == 0
        assert (await migrate(client, *REVISIONS))["status"] == "already_active"

    async with Redis.from_url(url + "/2") as client:
        source, offline, public, private = fixtures(now)
        assert await client.set(ROOM_STATE_KEY, source, nx=True)
        stage = room_migration._stage

        async def interrupted(*args):
            await stage(*args)
            raise InterruptedError

        with patch.object(room_migration, "_stage", interrupted), pytest.raises(InterruptedError):
            await migrate(client, *REVISIONS, now=now)
        partial = await client.hgetall(ROOM_HASH)
        assert BATCH in partial and ACTIVE not in partial
        store = RedisRoomStateStore(url + "/2")
        try:
            with pytest.raises(RuntimeError):
                await store.load()
            with pytest.raises(RuntimeError):
                await store.save({"arcade": {}})
            assert await client.hgetall(ROOM_HASH) == partial
            assert await client.get(ROOM_STATE_KEY) == source
            with pytest.raises(RuntimeError):
                await migrate(client, "c" * 40, REVISIONS[1])
            result = await migrate(client, *REVISIONS, now=now + timedelta(minutes=1))
            assert result["expired"] == {"lobby": 1, "multiplayer": 1, "solo": 1, "finished": 1}
            assert result["total"] == result["migrated"] + 4
            assert result["cutoff"] == now.isoformat() and result["status"] == "active"
            fields = await client.hgetall(ROOM_HASH)
            # The finished room expires first. The multiplayer room was offline for eight minutes.
            for seconds, count in ((59, 0), (60, 1), (119, 1), (120, 2)):
                assert verify_fields(fields, now + timedelta(seconds=seconds))["expiredSince"] == count
            assert (await migrate(client, *REVISIONS))["status"] == "already_active"
            assert await client.hgetall(ROOM_HASH) == fields
            stored = read_fields(fields)[2]
            assert stored["OLD1"].host.account_id == "legacy"
            assert stored[offline.code].undo_history == offline.undo_history
            assert stored[offline.code].game_id == offline.game_id
            assert not visible_in_lobby(stored[private.code]) and visible_in_lobby(stored[public.code])
            rt = ArcadeRealtime()
            with patch.object(realtime, "arcade_realtime", rt), patch.object(realtime, "room_state_store", store):
                await realtime.restore_room_state()
                assert rt.rooms.offline_expires_at(rt.rooms.rooms[offline.code]) == now + timedelta(minutes=2)
                assert rt.rooms.rooms[public.code].all_humans_offline_since == now
                assert not rt.rooms.rooms[private.code].listed
                first = await client.hgetall(ROOM_HASH)
                rt.rooms.rooms[public.code].name = "changed"
                await realtime.persist_room_state()
                second = await client.hgetall(ROOM_HASH)
                changed = {k for k in first if first[k] != second[k]}
                assert changed == {ACTIVE, room_field(public.code)}
                await realtime.restore_room_state()
                assert rt.rooms.rooms[public.code].name == "changed"
                assert rt.rooms.rooms[public.code].all_humans_offline_since == now
                assert not rt.rooms.rooms[offline.code].recorded
                assert (await migrate(client, *REVISIONS))["generation"] > 0
                rt.rooms.rooms.clear()
                await realtime.persist_room_state()
                assert set(await client.hkeys(ROOM_HASH)) == {BATCH, ACTIVE}
                reused = rt.rooms.create_room("hanoi", "New", "new")[0]
                rt.rooms.rooms.pop(reused.code)
                reused.code = public.code
                rt.rooms.rooms[public.code] = reused
                await realtime.persist_room_state()
                await realtime.restore_room_state()
                assert rt.rooms.rooms[public.code].game_key == "hanoi"
            assert await client.get(ROOM_STATE_KEY) == source
            await client.hdel(ROOM_HASH, ACTIVE)
            with pytest.raises(RuntimeError):
                await store.load()
            assert not store.ready
            with pytest.raises(RuntimeError, match="refusing to reimport"):
                await migrate(client, *REVISIONS)
            await client.delete(ROOM_HASH)
            with pytest.raises(RuntimeError, match="refusing to reimport"):
                await migrate(client, *REVISIONS)
        finally:
            await store.close()
        print(json.dumps(result, sort_keys=True))
    await invalid_sources(url)
    print("PASS: isolated migration, interruption, replay, expiry, code reuse and incremental writes")


async def invalid_sources(url: str):
    manager = ArcadeRoomManager(realtime.arcade_realtime.engines)
    first = manager.create_room("go", "Test", "duplicate")[0]
    other = ArcadeRoomManager(manager.engines).create_room("go", "Other", "duplicate")[0]
    invalid = [
        None, b"invalid", pickle.dumps({"version": 3, "arcade": {}}),
        encode_snapshot({first.code: first, "BAD": None}),
        encode_snapshot({first.code: first, other.code: other}),
    ]
    first.game_key = "unknown"
    invalid.append(encode_snapshot({first.code: first}))
    first.game_key = "hanoi"
    invalid.append(encode_snapshot({first.code: first}))
    async with Redis.from_url(url + "/3") as client:
        for source in invalid:
            if source is not None:
                await client.set(ROOM_STATE_KEY, source)
            with pytest.raises((ValueError, RuntimeError, pickle.UnpicklingError)):
                await migrate(client, *REVISIONS)
            assert await client.get(ROOM_STATE_KEY) == source and not await client.exists(ROOM_HASH)
    async with Redis.from_url(url + "/4") as client:
        source = encode_snapshot({other.code: other})
        await client.set(ROOM_STATE_KEY, source)
        stage = room_migration._stage

        async def corrupt(*args):
            await stage(*args)
            await client.hset(ROOM_HASH, room_field(other.code), b"bad")

        with patch.object(room_migration, "_stage", corrupt), pytest.raises(RuntimeError):
            await migrate(client, *REVISIONS)
        assert not await client.hexists(ROOM_HASH, ACTIVE)
        assert await client.get(ROOM_STATE_KEY) == source
        assert (await migrate(client, *REVISIONS))["migrated"] == 1
    async with Redis.from_url(url + "/5") as client:
        await client.set(ROOM_STATE_KEY, source)

        async def old_writer(*args):
            await stage(*args)
            await client.set(ROOM_STATE_KEY, encode_snapshot({}))

        with patch.object(room_migration, "_stage", old_writer), pytest.raises(RuntimeError):
            await migrate(client, *REVISIONS)
        assert not await client.hexists(ROOM_HASH, ACTIVE)
        with pytest.raises(RuntimeError, match="does not match"):
            await migrate(client, *REVISIONS)


if __name__ == "__main__":
    with disposable_redis() as endpoint:
        asyncio.run(exercise(endpoint))
