import asyncio

from backend.app.arcade.rooms import ArcadeRoomManager
from backend.app.games.registry import build_engine_registry
from backend.app.room_state import RedisRoomStateStore


class FakeRedis:
    def __init__(self) -> None:
        self.value: bytes | None = None

    async def get(self, _: str) -> bytes | None:
        return self.value

    async def set(self, _: str, value: bytes) -> None:
        self.value = value


async def test_room_state_round_trip_preserves_unified_game_rooms() -> None:
    arcade = ArcadeRoomManager(build_engine_registry())
    avalon_room, _, _ = arcade.create_room(
        "avalon", "亚瑟", "account-a"
    )
    arcade_room, _, _ = arcade.create_room(
        "hanoi", "梅林", "account-b", {"discCount": 5}
    )
    fake_redis = FakeRedis()
    writer = RedisRoomStateStore(None)
    writer.client = fake_redis  # type: ignore[assignment]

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
    store = RedisRoomStateStore(None)
    store.client = FakeRedis()  # type: ignore[assignment]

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
    import pickle
    from unittest.mock import AsyncMock, Mock

    import pytest
    from backend.app import main, realtime

    fake = FakeRedis()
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
    payloads = [None, b"broken", pickle.dumps({"version": 77, "arcade": {}}),
                pickle.dumps({"version": 1}),
                pickle.dumps({"version": 1, "arcade": {room.code: room, "bad": None}})]
    for payload in payloads:
        fake.value = payload
        with pytest.raises((RuntimeError, ValueError, pickle.UnpicklingError)):
            async with main.lifespan(main.api):
                pytest.fail("Invalid snapshot must block startup")
        with pytest.raises(RuntimeError, match="writes are disabled"):
            await realtime.persist_room_state()
        assert fake.value == payload
    warmup.assert_not_awaited()


async def test_read_timeout_then_writable_does_not_replace_snapshot(monkeypatch):
    from unittest.mock import AsyncMock

    import pytest
    from backend.app import realtime
    from backend.app.room_state import encode_snapshot

    store = RedisRoomStateStore(None)
    store.client = AsyncMock()
    store.client.get.side_effect = TimeoutError
    monkeypatch.setattr(realtime, "room_state_store", store)
    with pytest.raises(TimeoutError):
        await realtime.restore_room_state()
    with pytest.raises(RuntimeError, match="writes are disabled"):
        await realtime.persist_room_state()
    store.client.set.assert_not_awaited()
    store.client.get.side_effect = None
    store.client.get.return_value = encode_snapshot({})
    await realtime.restore_room_state()
    assert store.ready and not realtime.arcade_realtime.rooms.rooms


async def test_duplicate_seat_is_not_partially_restored(monkeypatch):
    from backend.app import realtime
    from backend.app.arcade.realtime import ArcadeRealtime
    from backend.app.room_state import encode_snapshot
    import pytest

    runtime = ArcadeRealtime()
    current, _, _ = runtime.rooms.create_room("hanoi", "original", "original")
    one = ArcadeRoomManager(runtime.engines)
    r1, _, _ = one.create_room("hanoi", "甲", "same")
    r2, _, _ = ArcadeRoomManager(runtime.engines).create_room("hanoi", "乙", "same")
    store = RedisRoomStateStore(None)
    store.client = FakeRedis()
    payload = encode_snapshot({r1.code: r1, r2.code: r2})
    store.client.value = payload
    monkeypatch.setattr(realtime, "arcade_realtime", runtime)
    monkeypatch.setattr(realtime, "room_state_store", store)
    with pytest.raises(ValueError, match="duplicated"):
        await realtime.restore_room_state()
    assert not store.ready and store.client.value == payload
    assert runtime.rooms.active_room_for_account("original")[0] is current
