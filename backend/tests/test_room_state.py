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
        restored = await store.load()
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
