from __future__ import annotations

import base64
import gzip
import json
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
from backend.app.games.deepwild.progress import unpack, valid_picks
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


async def land(manager, engine, room, picks=(0, 1, 2, 3)):
    for slot, look in enumerate(picks):
        manager.act(room, room.players[slot % 2].id, "command", {"type": "pick", "look": look})
    for player in room.players:
        manager.act(room, player.id, "command", {"type": "launch"})
    assert await engine.tick(room)
    return room.state.progress.id


def test_pick_validation_keeps_unfinished_drafts_out_of_saves():
    assert valid_picks([5, 0])
    assert valid_picks([14, 15, 16, 17])
    assert valid_picks([17, 18, 19, 20])
    assert valid_picks([21, 26, 27, 33])
    assert valid_picks([None, 0, None, 33], drafting=True)
    for picks in ([0, 6], [0, 0], [1, 2, 3], [0, 1, 2, None], [0, 1, 2, 34],
                  [0, 1, 2, 0], [0, 1, 2, True], [0, 1, 2, []]):
        assert not valid_picks(picks)


async def test_full_draft_waits_for_both_confirmations_even_after_worker_restart(expedition):
    manager, engine, store, room = expedition
    first, second = room.players
    manager.act(room, first.id, "command", {"type": "shuffle"})
    manager.act(room, first.id, "command", {"type": "pick", "look": 0})
    for player in room.players:
        manager.act(room, player.id, "command", {"type": "random"})
    manager.act(room, first.id, "command", {"type": "launch"})
    assert await engine.tick(room)
    picks = room.state.picks.copy()
    assert picks[0] == 0 and len(set(picks)) == 4 and None not in picks
    assert room.state.errors == ["", ""]
    assert not await engine.tick(room)
    assert not store.list_for("b")
    with pytest.raises(GameRuleError, match="着陆"):
        manager.act(room, first.id, "save", {})
    await engine.close()
    manager.act(room, second.id, "command", {"type": "launch"})
    assert await engine.tick(room)
    assert room.state.picks == picks
    record = store.get(room.state.progress.id, "b")
    assert record["crew"] == 4
    crew = unpack(record)["s"]["colony"]["crew"]
    assert [(a["look"], a["owner"]) for a in crew] == [(n, i % 2) for i, n in enumerate(picks)]


@pytest.mark.parametrize("seed, founder, trait", [(19, 17, "bloom"), (4, 26, "origami")])
async def test_only_an_offered_rare_founder_can_join_and_keeps_their_trait(
    expedition, seed, founder, trait
):
    manager, engine, store, room = expedition
    # Neither Rust seed offers Obsidian (14).
    room.state.seed = seed
    manager.act(room, room.host.id, "command", {"type": "pick", "look": 14})
    assert await engine.tick(room)
    assert room.state.errors[0] and room.state.picks == [None] * 4
    key = await land(manager, engine, room, (founder, 1, 2, 3))
    await engine.close()
    engine._restore(room, store.get(key, "b"))
    assert await engine.tick(room)
    manager.act(room, room.host.id, "save", {})
    crew = unpack(store.get(key, "a"))["s"]["colony"]["crew"]
    assert (crew[0]["pioneer"], crew[0]["trait"], crew[0]["owner"]) == (founder, trait, 0)


async def test_legendary_founders_keep_their_seats_and_travelers_after_reload(expedition):
    manager, engine, store, room = expedition
    # This Rust seed offers 18 and 33 at landing. Only the later wave offers 30.
    room.state.seed = 14422
    manager.act(room, room.host.id, "command", {"type": "pick", "look": 30})
    assert await engine.tick(room)
    assert room.state.errors[0] and room.state.picks == [None] * 4
    key = await land(manager, engine, room, (18, 33, 2, 3))
    record = store.get(key, "b")
    candidates = unpack(record)["s"]["colony"]["candidates"]
    assert any(a.get("pioneer") == 30 and a["trait"] == "meteor" for a in candidates)
    assert all(a["look"] >= simulation.FOUNDER_POOL_SIZE for a in candidates)

    await engine.close()
    engine._restore(room, record)
    assert await engine.tick(room)
    manager.act(room, room.players[1].id, "save", {})
    saved = unpack(store.get(key, "a"))
    assert saved["picks"] == [18, 33, 2, 3]
    colony = saved["s"]["colony"]
    assert [(a["pioneer"], a["trait"], a["owner"]) for a in colony["crew"][:2]] == [
        (18, "glacier", 0), (33, "weaver", 1),
    ]
    assert colony["candidates"] == candidates


async def test_loaded_two_founder_world_keeps_the_original_crew(expedition):
    manager, engine, store, room = expedition
    key = await land(manager, engine, room)
    record = store.get(key, "a")
    world = unpack(record)
    # Reproduce the original two-founder layout without changing the snapshot format.
    world["picks"] = world["picks"][:2]
    world["active"] = world["active"][:2]
    colony = world["s"]["colony"]
    colony["crew"] = colony["crew"][:2]
    record["crew"] = 2
    record["packet"] = base64.b64encode(gzip.compress(json.dumps(world).encode())).decode()
    await engine.close()
    engine._restore(room, record)
    assert await engine.tick(room)
    manager.act(room, room.host.id, "save", {})
    saved = unpack(store.get(key, "b"))
    assert saved["picks"] == [0, 1]
    assert len(saved["s"]["colony"]["crew"]) == 2
    assert saved["s"]["elapsed"] > world["s"]["elapsed"]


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
    assert loaded.state.packet == expected and loaded.state.picks == [0, 1, 2, 3]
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
