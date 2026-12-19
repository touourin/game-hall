from __future__ import annotations

import shutil
from copy import deepcopy
from datetime import datetime, timedelta, timezone

import pytest

from backend.app.accounts import AccountStore
from backend.app.arcade.admission import visible_in_lobby
from backend.app.arcade.rooms import ArcadeRoomError, ArcadeRoomManager
from backend.app.arcade.views import build_room_view
from backend.app.games.base import GameRuleError
from backend.app.games.deepwild import DeepwildEngine
from backend.app.games.deepwild import engine as simulation
from backend.app.games.deepwild.saves import DeepwildSaves

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js required")


@pytest.fixture
async def expedition(tmp_path):
    accounts = AccountStore(tmp_path / "hall.sqlite")
    accounts.initialize()
    store = DeepwildSaves(accounts.engine)
    engine = DeepwildEngine(store)
    manager = ArcadeRoomManager({"deepwild": engine})
    room, host, _ = manager.create_room(
        "deepwild", "甲", "a", {"planet": "rust", "hard": True}, room_name="温室"
    )
    manager.join_room(room.code, "deepwild", "乙", "b")
    manager.start(room, host.id)
    try:
        yield manager, engine, store, room
    finally:
        await engine.close()
        accounts.dispose()


async def land(manager, engine, room):
    for seat, look in enumerate([4, 2]):
        manager.act(room, room.players[seat].id, "command", {"type": "pick", "look": look})
    assert await engine.tick(room)
    return room.state.progress.id


async def test_periodic_checkpoint_tracks_simulation_and_skips_unchanged_frames(expedition, monkeypatch):
    manager, engine, store, room = expedition
    monkeypatch.setattr(simulation, "AUTOSAVE_TICKS", 2)
    key = await land(manager, engine, room)
    assert await engine.tick(room)
    assert store.get(key, "a")["version"] == 1
    assert await engine.tick(room)
    manager.act(room, room.host.id, "save", {})
    assert store.get(key, "b")["version"] == 2
    assert store.get(key, "b")["packet"] == room.state.packet


async def test_restore_after_expiry_is_private_and_preserves_seats_with_new_host(expedition):
    manager, engine, store, room = expedition
    with pytest.raises(GameRuleError, match="着陆"):
        manager.act(room, room.host.id, "save", {})
    key = await land(manager, engine, room)
    first = store.get(key, "a")
    assert first["name"] == "温室" and first["version"] == 1
    assert await engine.tick(room)
    expected = room.state.packet
    assert expected != first["packet"]
    now = datetime.now(timezone.utc)
    for player in room.players:
        player.connected = False
    manager.update_presence(room, now=now)
    assert store.get(key, "b")["packet"] == expected
    manager.maintain(now=now + timedelta(minutes=11))
    assert not manager.rooms
    await engine.close()

    outsider, stranger, _ = manager.create_room("deepwild", "丙", "c")
    with pytest.raises(GameRuleError, match="找不到"):
        manager.create_room("deepwild", "丙", "c", {"saveId": key}, switch_from=stranger)
    assert not store.list_for("c")
    assert store.list_for("a")[0]["partner"] == "乙"
    assert store.list_for("b")[0]["partner"] == "甲"
    loaded, host, _ = manager.create_room(
        "deepwild", "乙", "b", {"saveId": key, "listed": True, "hard": False}
    )
    assert not visible_in_lobby(loaded)
    assert loaded.options["planet"] == "rust" and loaded.options["hard"]
    assert not build_room_view(loaded, host, engine)["actions"]["canEditRules"]
    with pytest.raises(ArcadeRoomError):
        manager.update_options(loaded, host.id, {"listed": True})
    with pytest.raises(GameRuleError, match="已经开房"):
        manager.create_room("deepwild", "甲", "a", {"saveId": key})
    with pytest.raises(ArcadeRoomError, match="原来的两位"):
        manager.join_room(loaded.code, "deepwild", "丙", "c", switch_from=stranger)
    assert manager.active_room_for_account("c") == (outsider, stranger)
    _, partner, _ = manager.join_room(loaded.code, "deepwild", "甲", "a")
    manager.start(loaded, host.id)
    assert loaded.players == [partner, host] and host.seat == 1 and loaded.host is host
    assert loaded.state.packet == expected and loaded.state.picks == [4, 2]
    assert await engine.tick(loaded)
    with pytest.raises(GameRuleError):
        manager.act(loaded, partner.id, "save", {"packet": first["packet"]})
    manager.act(loaded, partner.id, "save", {})
    assert store.get(key, "a")["packet"] == loaded.state.packet != expected
    assert await engine.tick(loaded)
    manager.abandon(loaded, host.id)
    assert store.get(key, "b")["packet"] == loaded.state.packet
    manager.leave(loaded, partner.id)
    fresh, captain, _ = manager.create_room("deepwild", "甲", "a")
    manager.join_room(fresh.code, "deepwild", "乙", "b")
    manager.start(fresh, captain.id)
    assert await land(manager, engine, fresh) != key
    assert len(store.list_for("a")) == len(store.list_for("b")) == 2


async def test_newer_sql_progress_wins_over_an_older_room_and_end_table_saves(expedition):
    manager, engine, store, room = expedition
    key = await land(manager, engine, room)
    stale = deepcopy(room)
    assert await engine.tick(room)
    manager.act(room, room.host.id, "save", {})
    engine.repair_restored_room(stale)
    assert room.state.packet == stale.state.packet
    assert room.state.progress.version == stale.state.progress.version == 2
    assert await engine.tick(room)
    expected = room.state.packet
    manager.request_game_action(room, room.host.id, "end_table")
    manager.resolve_game_request(room, room.players[1].id, True)
    assert room.phase == "lobby" and not room.state.packet
    assert store.get(key, "a")["packet"] == expected


async def test_pause_retries_failed_writes_and_never_reports_false_success(expedition, monkeypatch):
    manager, engine, store, room = expedition
    key = await land(manager, engine, room)
    first = room.state.packet

    def unavailable(**kwargs):
        raise OSError("database temporarily unavailable")

    with monkeypatch.context() as patch:
        patch.setattr(store, "write", unavailable)
        manager.act(room, room.host.id, "command", {"type": "speed", "value": 0})
        assert await engine.tick(room)
        assert engine.view(room, room.host)["save"]["error"]
        with pytest.raises(GameRuleError, match="保存失败"):
            manager.act(room, room.host.id, "save", {})
        with pytest.raises(GameRuleError, match="保存失败"):
            manager.abandon(room, room.host.id)
        assert room.phase == "playing" and store.get(key, "a")["packet"] == first
    room.state.progress.retry_at = 0
    assert await engine.tick(room)
    assert not room.state.progress.error and room.state.speed == 0
    assert store.get(key, "a")["packet"] == room.state.packet != first


async def test_hardcore_death_closes_even_a_stale_copy(expedition, monkeypatch):
    manager, engine, store, room = expedition
    key = await land(manager, engine, room)
    stale = deepcopy(room)
    simulate = simulation.simulate

    async def death(*args):
        frame = await simulate(*args)
        return {**frame, "dead": True, "panel": "death"}

    monkeypatch.setattr(simulation, "simulate", death)
    assert await engine.tick(room)
    assert room.phase == "finished" and store.get(key, "a") is None
    engine.repair_restored_room(stale)
    assert stale.phase == "finished" and not store.list_for("b")
