import asyncio

import pytest

from backend.app.arcade.rooms import ArcadeRoomManager
from backend.app.games.registry import build_engine_registry
from backend.app.room_state import (
    ACTIVE, BATCH, RedisRoomStateStore, encode_room, room_field,
)
from backend.tests.room_transport import MemoryRooms


async def open_store(transport: MemoryRooms) -> RedisRoomStateStore:
    store = RedisRoomStateStore(None)
    store.client = transport
    await store.load()
    store.ready = True
    return store


async def test_room_state_round_trip_preserves_unified_game_rooms() -> None:
    arcade = ArcadeRoomManager(build_engine_registry())
    avalon_room, _, _ = arcade.create_room(
        "avalon", "亚瑟", "account-a"
    )
    arcade_room, _, _ = arcade.create_room(
        "hanoi", "梅林", "account-b", {"discCount": 5}
    )
    fake_redis = MemoryRooms()
    writer = await open_store(fake_redis)

    await writer.save({"arcade": arcade.rooms})
    reader = RedisRoomStateStore(None)
    reader.client = fake_redis  # type: ignore[assignment]
    restored = await reader.load()

    assert restored is not None
    assert restored["arcade"][avalon_room.code].game_key == "avalon"
    assert restored["arcade"][avalon_room.code].players[0].account_id == "account-a"
    assert restored["arcade"][arcade_room.code].options["discCount"] == 5


async def test_snapshot_ignores_lock_waiters_during_and_after_simulation() -> None:
    arcade = ArcadeRoomManager(build_engine_registry())
    room, _, _ = arcade.create_room("deepwild", "探索者", "account-a")
    store = await open_store(MemoryRooms())

    async def player_action() -> None:
        async with room.lock:
            room.revision += 1

    async def check_snapshot() -> None:
        await store.save({"arcade": arcade.rooms})
        reader = RedisRoomStateStore(None)
        reader.client = store.client
        restored = await reader.load()
        assert restored is not None
        saved = restored["arcade"][room.code]
        assert saved.revision == room.revision
        assert not saved.lock.locked()

    async with room.lock:
        waiting = asyncio.create_task(player_action())
        await asyncio.sleep(0)
        assert not waiting.done()
        await check_snapshot()
        assert room.lock.locked()
    await waiting
    await check_snapshot()


async def test_invalid_and_missing_rooms_fail_closed_even_on_shutdown(monkeypatch):
    from unittest.mock import AsyncMock, Mock

    from backend.app import main, realtime

    fake = MemoryRooms()
    store = RedisRoomStateStore(None)
    store.client = fake
    monkeypatch.setattr(realtime, "room_state_store", store)
    monkeypatch.setattr(store, "close", AsyncMock())
    monkeypatch.setattr(main, "account_store", Mock())
    monkeypatch.setattr(main, "DeepwildSaves", Mock())
    monkeypatch.setattr(main, "access_signing_secret", Mock())
    monkeypatch.setattr(main, "configure_logging", Mock())
    monkeypatch.setattr(main, "close_game_engines", AsyncMock())
    warmup = AsyncMock()
    monkeypatch.setattr(main, "warm_game_engines", warmup)
    manager = ArcadeRoomManager(build_engine_registry())
    room, _, _ = manager.create_room("hanoi", "甲", "a")
    initial = MemoryRooms(manager.rooms)
    fake.receipt = initial.receipt
    valid = initial.fields
    payloads = [
        {}, {BATCH: valid[BATCH]}, {ACTIVE: valid[ACTIVE]},
        {**valid, ACTIVE: b"invalid"}, {**valid, BATCH: b'{"version":77}'},
        {**valid, room_field(room.code): b"corrupt"}, {**valid, b"BAD": encode_room(room)},
        {BATCH: valid[BATCH], ACTIVE: valid[ACTIVE]},
    ]
    for payload in payloads:
        fake.fields = payload.copy()
        with pytest.raises((RuntimeError, ValueError)):
            async with main.lifespan(main.api):
                pytest.fail("Invalid snapshot must block startup")
        with pytest.raises(RuntimeError, match="writes are disabled"):
            await realtime.persist_room_state()
        assert fake.fields == payload and not fake.writes
    warmup.assert_not_awaited()


async def test_read_timeout_then_writable_does_not_replace_snapshot(monkeypatch):
    from backend.app import realtime

    store = RedisRoomStateStore(None)
    fake = MemoryRooms()
    store.client = fake
    fake.failure = TimeoutError()
    monkeypatch.setattr(realtime, "room_state_store", store)
    with pytest.raises(TimeoutError):
        await realtime.restore_room_state()
    with pytest.raises(RuntimeError, match="writes are disabled"):
        await realtime.persist_room_state()
    assert not fake.writes
    fake.failure = None
    await realtime.restore_room_state()
    assert store.ready and not realtime.arcade_realtime.rooms.rooms


async def test_duplicate_seat_is_not_partially_restored(monkeypatch):
    from backend.app import realtime
    from backend.app.arcade.realtime import ArcadeRealtime

    runtime = ArcadeRealtime()
    current, _, _ = runtime.rooms.create_room("hanoi", "original", "original")
    one = ArcadeRoomManager(runtime.engines)
    r1, _, _ = one.create_room("hanoi", "甲", "same")
    r2, _, _ = ArcadeRoomManager(runtime.engines).create_room("hanoi", "乙", "same")
    store = RedisRoomStateStore(None)
    store.client = MemoryRooms({r1.code: r1, r2.code: r2})
    payload = store.client.fields.copy()
    monkeypatch.setattr(realtime, "arcade_realtime", runtime)
    monkeypatch.setattr(realtime, "room_state_store", store)
    with pytest.raises(ValueError, match="duplicated"):
        await realtime.restore_room_state()
    assert not store.ready and store.client.fields == payload and not store.client.writes
    assert runtime.rooms.active_room_for_account("original")[0] is current


async def test_v2_writes_only_changed_rooms_and_retains_an_empty_manifest():
    manager = ArcadeRoomManager(build_engine_registry())
    first, player, _ = manager.create_room("hanoi", "first", "one")
    second, _, _ = manager.create_room("gomoku", "second", "two")
    transport = MemoryRooms(manager.rooms)
    store = await open_store(transport)
    state = {"arcade": manager.rooms}
    await store.save(state)
    assert transport.writes == []
    before = transport.fields[room_field(second.code)]
    player.connected = False  # Presence can change without incrementing a revision.
    await store.save(state)
    assert transport.writes == [({room_field(first.code)}, set())]
    assert transport.fields[room_field(second.code)] == before
    del manager.rooms[first.code]
    await store.save(state)
    assert transport.writes[-1] == (set(), {room_field(first.code)})
    manager.rooms.clear()
    await store.save(state)
    assert set(transport.fields) == {ACTIVE, BATCH}
    reader = await open_store(transport)
    assert (await reader.load())["arcade"] == {}
    second.code = first.code
    manager.rooms[second.code] = second
    await store.save(state)
    assert (await reader.load())["arcade"][first.code].game_key == "gomoku"


async def test_an_old_writer_cannot_replace_a_new_generation():
    transport = MemoryRooms()
    first, stale = await open_store(transport), await open_store(transport)
    room, _, _ = ArcadeRoomManager(build_engine_registry()).create_room("hanoi", "one", "one")
    await first.save({"arcade": {room.code: room}})
    fields = transport.fields.copy()
    room.name = "stale"
    with pytest.raises(RuntimeError, match="generation"):
        await stale.save({"arcade": {room.code: room}})
    assert transport.fields == fields and not stale.ready


@pytest.mark.parametrize("committed", [True, False])
async def test_lost_redis_reply_is_resolved_before_the_next_change(monkeypatch, committed):
    transport = MemoryRooms()
    store = await open_store(transport)
    room, _, _ = ArcadeRoomManager(build_engine_registry()).create_room("hanoi", "one", "one")
    state = {"arcade": {room.code: room}}
    original = transport.eval

    async def timeout(*args):
        if committed:
            await original(*args)
        raise TimeoutError

    with monkeypatch.context() as patch:
        patch.setattr(transport, "eval", timeout)
        with pytest.raises(TimeoutError):
            await store.save(state)
    room.name = "new"
    await store.save(state)
    assert len(transport.writes) == 1 + int(committed)
    assert (await store.load())["arcade"][room.code].name == "new"


async def test_failed_deepwild_repair_does_not_finish_or_rewrite_a_match(monkeypatch):
    from unittest.mock import Mock
    from backend.app import realtime
    from backend.app.arcade.realtime import ArcadeRealtime

    runtime = ArcadeRealtime()
    engine = runtime.engines["deepwild"]
    engine.saves = Mock()
    engine.saves.get.side_effect = ConnectionError("temporary")
    manager = ArcadeRoomManager(runtime.engines)
    room, player, _ = manager.create_room("deepwild", "first", "one")
    manager.join_room(room.code, "deepwild", "second", "two")
    manager.start(room, player.id)
    transport = MemoryRooms(manager.rooms)
    initial = transport.fields.copy()
    store = RedisRoomStateStore(None)
    store.client = transport
    monkeypatch.setattr(realtime, "room_state_store", store)
    monkeypatch.setattr(realtime, "arcade_realtime", runtime)
    with pytest.raises(ConnectionError):
        await realtime.restore_room_state()
    assert not store.ready and not runtime.rooms.rooms
    assert transport.fields == initial and not transport.writes
