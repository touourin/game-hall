from __future__ import annotations

import asyncio
import base64
import gzip
import json
import shutil
from datetime import datetime, timezone
from unittest.mock import AsyncMock

import pytest

from backend.app.arcade.admission import can_invite_friends, visible_in_lobby
from backend.app.arcade.models import ArcadeRoom
from backend.app.arcade.realtime import ArcadeRealtime
from backend.app.arcade.rooms import (
    DISCONNECT_FORFEIT_GRACE,
    ArcadeRoomError,
    ArcadeRoomManager,
)
from backend.app.arcade.views import build_room_view
from backend.app.games.base import GameRuleError
from backend.app.games.deepwild import DEEPWILD_GAME, DeepwildEngine
from backend.app.games.deepwild import engine as deepwild
from backend.app.games.registry import game_registration


def expedition(*, guest: bool = False, **options):
    engine = DeepwildEngine()
    manager = ArcadeRoomManager({engine.key: engine})
    room, host, _ = manager.create_room(engine.key, "甲", "a", options)
    _, partner, token = manager.join_room(
        room.code, engine.key, "乙", "b", is_guest=guest
    )
    manager.start(room, host.id)
    assert room.players == [host, partner]
    assert [p.seat for p in room.players] == [0, 1]
    return engine, manager, room, token


def submit(manager, room, seat, kind, **params):
    manager.act(room, room.players[seat].id, "command", {"type": kind, **params})


def packet(room: ArcadeRoom):
    return json.loads(gzip.decompress(base64.b64decode(room.state.packet)))


def reply(**changes):
    return {
        "packet": "checkpoint", "picks": [0, 1, 2, 3], "speed": 1,
        "summary": {"day": 1, "planet": 0, "crew": 4},
        "errors": ["", ""], "panel": "", "dead": False, "won": False,
        **changes,
    }


def test_official_two_player_casual_room_and_guest_options():
    assert game_registration("deepwild") is DEEPWILD_GAME
    assert DEEPWILD_GAME.catalog.order == 96
    assert DEEPWILD_GAME.catalog.players == "1–2 人"
    assert DEEPWILD_GAME.source == "official"
    engine = DEEPWILD_GAME.create_engine()
    assert engine.name == "深境纪元"
    assert engine.min_players == engine.max_players == 2
    assert engine.realtime_tick_rate == engine.realtime_snapshot_rate == 10
    manager = ArcadeRoomManager({engine.key: engine})
    room, host, _ = manager.create_room("deepwild", "新手", "a", is_guest=True)
    assert room.options == {
        "allowSpectators": False, "allowGuests": True, "planet": "moss", "hard": False,
        "listed": True,
    }
    assert visible_in_lobby(room)
    with pytest.raises(ArcadeRoomError):
        manager.start(room, host.id)
    manager.join_room(room.code, "deepwild", "旅人", "b", is_guest=True)
    with pytest.raises(ArcadeRoomError):
        manager.join_room(room.code, "deepwild", "路人", "c")
    manager.start(room, host.id)
    assert room.phase == "playing" and not room.stats_eligible
    assert room.state.seed % 3 == 0 and not room.state.hard
    assert not room.state.packet and room.state.tick == 0
    assert not room.options["allowSpectators"]
    for options in ({"planet": 0}, {"planet": "water"}, {"hard": 1}, {"hard": "false"}, {"listed": 0}):
        with pytest.raises(GameRuleError):
            engine.room_options(options)


def test_private_expedition_allows_friends_and_codes_but_stays_out_of_the_lobby():
    engine = DeepwildEngine()
    manager = ArcadeRoomManager({engine.key: engine})
    room, host, _ = manager.create_room("deepwild", "队长", "a", {"listed": False})
    assert not visible_in_lobby(room)
    assert can_invite_friends(room, host, engine.max_players)
    manager.join_room(room.code, "deepwild", "同伴", "b", is_guest=True)
    assert len(room.players) == 2 and not visible_in_lobby(room)


@pytest.mark.parametrize("planet,index", [("moss", 0), ("rust", 1), ("frost", 2)])
def test_round_options_control_the_seed_and_not_the_seating(planet, index):
    engine, _, room, _ = expedition(planet=planet, hard=True, allowSpectators=True)
    assert room.state.seed % 3 == index
    assert room.state.hard and not room.stats_eligible
    assert not room.options["allowSpectators"]
    for player in room.players:
        game = build_room_view(room, player, engine)["game"]
        assert game == engine.realtime_frame(room, player)
        assert game == {
            "roomCode": room.code, "tick": 0, "revision": room.revision,
            "seed": room.state.seed, "hard": True, "picks": [None] * 4,
            "packet": "", "seat": player.seat, "online": [True, True],
            "error": "", "speed": 1,
        }


def test_only_commands_are_queued_with_strict_types_and_independent_seat_limits():
    _, manager, room, _ = expedition()
    first, second = room.players
    with pytest.raises(GameRuleError):
        manager.act(room, first.id, "resign", {})
    for invalid in [
        {}, {"type": []}, {"type": "pick", "look": True},
        {"type": "pick", "look": deepwild.FOUNDER_POOL_SIZE},
        {"type": "pick", "look": -1}, {"type": "pick", "look": 0, "seat": 1},
        {"type": "shuffle", "seed": 0}, {"type": "random", "look": 17},
        {"type": "launch", "picks": [0, 1, 2, 3]},
        {"type": "speed", "value": 3}, {"type": "eat", "planet": False},
        {"type": "eat", "inventory": {"food": 99}},
        {"type": "option", "key": "auto", "value": 1},
        {"type": "priority", "id": 0, "key": "build", "value": -1},
        {"type": "power", "x": 12, "y": 114, "key": "reset"},
        {"type": "gasmode", "x": 3, "y": 5, "value": "smoke"},
        {"type": "assign", "key": "dig", "from": {"x": 2, "y": 3}, "to": {"x": 224, "y": 3}},
        {"type": "assign", "key": "wire", "from": {"x": 2, "y": []}, "to": {"x": 5, "y": 3}},
        {"type": "drop", "key": "build", "plan": "unknown", "x": 1, "y": 3},
    ]:
        with pytest.raises(GameRuleError):
            manager.act(room, first.id, "command", invalid)
    assert not room.state.actions
    valid = {"type": "assign", "key": "heavywire", "from": {"x": 107, "y": 39},
             "to": {"x": 118, "y": 39}, "planet": 0}
    manager.act(room, first.id, "command", valid)
    valid["from"]["x"] = -1
    assert room.state.actions[0][1]["from"]["x"] == 107
    for _ in range(deepwild.MAX_PENDING_PER_SEAT - 1):
        submit(manager, room, 0, "pick", look=deepwild.FOUNDER_POOL_SIZE - 1)
    with pytest.raises(GameRuleError, match="频繁"):
        submit(manager, room, 0, "pick", look=3)
    submit(manager, room, 1, "pick", look=0)
    assert room.state.actions[-1] == [second.seat, {"type": "pick", "look": 0}]


def test_private_room_gas_commands_allow_species_and_outlet_modes_only():
    _, manager, room, _ = expedition(listed=False, planet="rust")
    command = {"type": "gasmode", "x": 117, "y": 38, "value": "steam", "planet": 1}
    for change in (
        {"value": "vacuum"}, {"value": "pressure"}, {"value": "smoke"}, {"value": []},
        {"value": True}, {"value": None}, {"x": 224}, {"y": -1}, {"planet": True},
        {"flow": 72}, {"gas": [100, 0, 0]}, {"seat": 1},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**command, **change})
    assert not room.state.actions
    for index, mode in enumerate((
        "oxygen", "carbon", "methane", "hydrogen", "chlorine", "natural", "steam", "polluted",
        "nitrogen", "sulfide", "ammonia", "auto", "rest",
    )):
        seat = index % 2
        submit(manager, room, seat, "gasmode", x=117, y=38, value=mode, planet=1)
        assert room.state.actions[-1] == [seat, {**command, "value": mode}]


def test_liquid_modes_belong_to_pumps_and_outlets_in_both_seats():
    _, manager, room, _ = expedition(listed=False, planet="rust")
    command = {"type": "liquidmode", "x": 107, "y": 39, "value": "oil", "planet": 1}
    for change in (
        {"value": "steam"}, {"value": "rest"}, {"value": "fresh"}, {"value": []},
        {"value": True}, {"value": None}, {"x": False}, {"y": 114}, {"planet": -1},
        {"type": "gasmode"}, {"sent": 1}, {"liquid": "lava"}, {"seat": 0},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**command, **change})
    assert not room.state.actions
    for index, mode in enumerate(("water", "sewage", "brine", "oil", "lava", "lox", "lhydrogen", "acid", "metal", "auto")):
        seat = index % 2
        submit(manager, room, seat, "liquidmode", x=107, y=39, value=mode, planet=1)
        assert room.state.actions[-1] == [seat, {**command, "value": mode}]


def test_husbandry_rejects_wrong_varieties_invalid_cells_and_client_supplied_stock():
    _, manager, room, _ = expedition(listed=False, planet="moss")
    command = {"type": "husbandry", "x": 106, "y": 35, "key": "crop", "value": "grain", "planet": 0}
    for change in (
        {"value": "puff"}, {"value": "wheat"}, {"value": True}, {"value": []},
        {"key": "species", "value": "grain"}, {"key": "species", "value": "wolf"},
        {"key": "breed", "value": 1}, {"key": "breed", "value": 0},
        {"key": "breed", "value": "true"}, {"key": "breed", "value": None},
        {"key": "feed"}, {"key": []}, {"seat": 1}, {"owner": 0},
        {"age": 95}, {"count": 3}, {"feed": 90}, {"irrigated": True},
        {"x": False}, {"x": -1}, {"x": 224}, {"y": 114}, {"planet": 3},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**command, **change})
    for missing in ("x", "y", "key", "value"):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {k: v for k, v in command.items() if k != missing})
    point = {"x": 106, "y": 39}
    with pytest.raises(GameRuleError):
        submit(manager, room, 1, "assign", key="ranch", count=1, **{"from": point, "to": point})
    assert not room.state.actions


@pytest.mark.parametrize("seat", [0, 1])
def test_husbandry_and_ranch_construction_queue_for_each_seat(seat):
    _, manager, room, _ = expedition(listed=False, planet="moss")
    point = {"x": 106, "y": 39}
    route = {"from": point, "to": point, "planet": 0}
    submit(manager, room, seat, "assign", key="ranch", **route)
    assert room.state.actions[-1] == [seat, {"type": "assign", "key": "ranch", **route}]
    for key, values in (
        ("crop", ("grain", "frost", "cap", "salt", "fodder", "ember")),
        ("species", ("puff", "beetle", "glider")),
        ("breed", (False, True)),
    ):
        for value in values:
            params = {"x": 106, "y": 35 if key == "crop" else 39, "key": key, "value": value, "planet": 0}
            submit(manager, room, seat, "husbandry", **params)
            assert room.state.actions[-1] == [seat, {"type": "husbandry", **params}]


@pytest.mark.parametrize("seat", [0, 1])
def test_capture_and_order_controls_preserve_seat_and_wildlife_id(seat):
    _, manager, room, _ = expedition(listed=False, planet="frost")
    target = {"id": 2**31 - 1, "planet": 2}
    order = {**target, "key": "capture", "x": 106, "y": 39}
    commands = [
        {"type": "capture", "id": 1},
        {"type": "capture", **target},
        {"type": "boost", **order, "value": True},
        {"type": "boost", **order, "value": False},
        {"type": "drop", **order, "value": True},
        {"type": "drop", **order},
    ]
    for command in commands:
        manager.act(room, room.players[seat].id, "command", command)
    assert room.state.actions == [[seat, command] for command in commands]


def test_capture_requires_an_id_and_rejects_client_supplied_simulation_state():
    _, manager, room, _ = expedition(listed=False)
    point = {"x": 106, "y": 39}
    capture = {"type": "capture"}
    drop = {"type": "drop", "key": "capture", **point}
    boost = {**drop, "type": "boost", "value": True}
    for command in (capture, drop, boost):
        for change in (
            {}, {"id": 0}, {"id": -1}, {"id": 2**31}, {"id": True}, {"id": 1.0},
            {"id": "1"}, {"id": []}, {"id": 1, "planet": 3}, {"id": 1, "owner": 1},
            {"id": 1, "plan": "ranch"}, {"id": 1, "species": "puff"}, {"id": 1, "ranch": 99},
        ):
            with pytest.raises(GameRuleError):
                manager.act(room, room.host.id, "command", {**command, **change})
    for command in (
        {**capture, "id": 1, **point}, {**capture, "id": 1, "value": True},
        {**drop, "id": 1, "x": -1}, {**boost, "id": 1, "y": 114},
        {**drop, "id": 1, "type": "boost"}, {**boost, "id": 1, "value": 1},
        {**drop, "id": 1, "key": "dig"}, {**boost, "id": 1, "key": "build", "plan": "ranch"},
        {"type": "assign", "key": "capture", "from": point, "to": point},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", command)
    assert not room.state.actions


def test_climate_blueprints_and_thermostat_allow_only_shared_controls():
    _, manager, room, _ = expedition(listed=False, planet="frost")
    command = {"type": "settemp", "x": 109, "y": 39, "value": 22, "planet": 2}
    for change in (
        {"value": 0}, {"value": 22.0}, {"value": 53}, {"value": "-10"},
        {"value": False}, {"value": []}, {"x": -1}, {"y": 114}, {"planet": 3},
        {"key": "cooler"}, {"active": True}, {"heat": [20]}, {"seat": 1},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**command, **change})
    assert not room.state.actions
    point = {"x": 109, "y": 39}
    submit(manager, room, 1, "power", key="fuel", **point, planet=2)
    assert room.state.actions[-1] == [1, {"type": "power", "key": "fuel", **point, "planet": 2}]
    for seat, plan in enumerate(("insulated", "cooler")):
        submit(manager, room, seat, "assign", key=plan, planet=2, **{"from": point, "to": point})
        submit(manager, room, seat, "drop", key="build", plan=plan, planet=2, **point)
    for index, target in enumerate((-10, 8, 22, 30, -200, -265)):
        seat = index % 2
        submit(manager, room, seat, "settemp", **point, value=target, planet=2)
        assert room.state.actions[-1] == [seat, {**command, "value": target}]


def test_heat_network_commands_allow_planning_but_not_client_supplied_flow():
    _, manager, room, _ = expedition(listed=False)
    point = {"x": 107, "y": 39}
    route = {"type": "assign", "key": "heatpipe", "from": point, "to": {"x": 117, "y": 39}}
    for change in ({"heatFlow": {}}, {"heatStock": 8}, {"active": True}, {"key": "heatPipes"}):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**route, **change})
    with pytest.raises(GameRuleError):
        submit(manager, room, 1, "boost", key="build", plan="unheatpipe", value=True, **point)
    assert not room.state.actions
    for index, plan in enumerate(("heatpipe", "radiator", "collector", "turbine")):
        seat = index % 2
        target = route["to"] if plan == "heatpipe" else point
        submit(manager, room, seat, "assign", key=plan, **{"from": point, "to": target})
        submit(manager, room, 1 - seat, "boost", key="build", plan=plan, value=True, **point)
        submit(manager, room, seat, "drop", key="build", plan=plan, **point)
    undo = {**route, "key": "unheatpipe"}
    manager.act(room, room.players[1].id, "command", undo)
    assert room.state.actions[-1] == [1, undo]


@pytest.mark.parametrize("layer", ["pipe", "duct"])
def test_fluid_lines_allow_mixed_material_orders_but_not_state_changes(layer):
    _, manager, room, _ = expedition(listed=False)
    start = {"x": 107, "y": 39}
    route = {"type": "assign", "key": layer, "from": start, "to": {"x": 116, "y": 39}}
    for change in (
        {"key": "hot" + layer}, {layer + "Kind": {}}, {layer + "Temp": 200},
        {"radiant" + layer + "Stock": 8}, {"owner": 1},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**route, **change})
    assert not room.state.actions
    for index, prefix in enumerate(("", "insulated", "radiant")):
        seat = index % 2
        plan = prefix + layer
        command = {**route, "key": plan}
        manager.act(room, room.players[seat].id, "command", command)
        assert room.state.actions[-1] == [seat, command]
        submit(manager, room, seat, "boost", key="build", plan=plan, value=True, **start)
        submit(manager, room, seat, "drop", key="build", plan=plan, **start)
    undo = {**route, "key": "un" + layer}
    manager.act(room, room.players[1].id, "command", undo)
    assert room.state.actions[-1] == [1, undo]


def test_resident_talents_require_known_keys_resident_ids_and_boolean_toggles():
    _, manager, room, _ = expedition()
    command = {"type": "talent", "id": 0, "key": "stride", "value": True}
    for change in (
        {"id": -1}, {"id": 224 * 114}, {"id": False}, {"id": 0.5},
        {"key": "dig"}, {"key": "guard"}, {"key": []},
        {"value": 0}, {"value": 1}, {"value": "true"}, {"value": None},
        {"level": 10}, {"planet": 3},
    ):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {**command, **change})
    for missing in ("id", "key", "value"):
        with pytest.raises(GameRuleError):
            manager.act(room, room.host.id, "command", {k: v for k, v in command.items() if k != missing})
    assert not room.state.actions
    for key in ("stride", "breath", "rest", "ration", "miner", "mason", "botany", "mentor"):
        submit(manager, room, 0, "talent", id=0, key=key, value=True)
        submit(manager, room, 1, "talent", id=224 * 114 - 1, key=key, value=False, planet=0)
        assert room.state.actions[-2:] == [
            [0, {**command, "key": key}],
            [1, {**command, "key": key, "id": 224 * 114 - 1, "value": False, "planet": 0}],
        ]


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js required for simulation")
async def test_draft_commands_do_not_accumulate_while_partner_is_offline():
    engine, manager, room, token = expedition()
    partner = room.players[1]
    try:
        for full in (False, True):
            if full:
                for seat in (0, 1):
                    submit(manager, room, seat, "random")
                assert await engine.tick(room)
                assert None not in room.state.picks and room.state.drafting
            partner.connected = False
            manager.update_presence(room)
            for action in ("pick", "shuffle", "random", "launch"):
                with pytest.raises(GameRuleError, match="同伴暂离"):
                    submit(manager, room, 0, action, **({"look": 0} if action == "pick" else {}))
            assert not room.state.actions
            manager.resume(room.code, token, partner.account_id)
            assert not await engine.tick(room)
        assert packet(room)["draft"]["rolls"] == [0, 0]
        assert packet(room)["draft"]["ready"] == [False, False]
        submit(manager, room, 0, "launch")
        assert await engine.tick(room)
        assert packet(room)["draft"]["ready"] == [True, False]
    finally:
        await engine.close()


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js required for simulation")
async def test_worker_pick_conflict_view_isolation_shared_orders_pause_and_reconnect():
    engine, manager, room, token = expedition(planet="rust", guest=True)
    first, second = room.players
    try:
        assert not await engine.tick(room)
        submit(manager, room, 0, "pick", look=0)
        submit(manager, room, 1, "pick", look=0)
        assert await engine.tick(room)
        assert room.state.tick == 1
        assert packet(room)["picks"] == [0, None, None, None]
        assert not engine.view(room, first)["error"]
        assert "同伴" in engine.realtime_frame(room, second)["error"]
        assert not await engine.tick(room)
        submit(manager, room, 1, "pick", look=1)
        submit(manager, room, 0, "pick", look=2)
        submit(manager, room, 1, "pick", look=3)
        submit(manager, room, 0, "launch")
        submit(manager, room, 1, "launch")
        submit(manager, room, 0, "speed", value=0)
        assert await engine.tick(room)
        assert not await engine.tick(room)
        start = packet(room)["s"]
        assert start["w"]["planet"] == 1
        assert [p["look"] for p in start["colony"]["crew"]] == [0, 1, 2, 3]
        assert [p["owner"] for p in start["colony"]["crew"]] == [0, 1, 0, 1]
        assert not engine.view(room, second)["error"]
        assert room.state.tick == 2 and room.state.speed == 0
        submit(manager, room, 0, "priority", id=0, key="build", value=5)
        copper = 101 if start["w"]["springs"][0]["x"] < start["w"]["landing"]["x"] else 121
        submit(manager, room, 1, "assign", key="dig", planet=1,
               **{"from": {"x": copper, "y": 38}, "to": {"x": copper + 1, "y": 39}})
        assert await engine.tick(room)
        paused = packet(room)["s"]
        assert paused["elapsed"] == start["elapsed"]
        assert len(paused["colony"]["orders"]) == 4
        assert paused["colony"]["crew"][0]["priorities"]["build"] == 5
        assert engine.view(room, first)["packet"] == engine.view(room, second)["packet"]

        # Lose both the transport and the worker cache. A returning player
        # must see the same world and the same seat before the clock moves.
        submit(manager, room, 0, "speed", value=2)
        second.connected = False
        manager.update_presence(room)
        assert not await engine.tick(room)
        assert engine.view(room, first)["online"] == [True, False]
        assert room.state.tick == 3 and packet(room)["s"] == paused
        await engine.close()
        restored, player = manager.resume(room.code, token, second.account_id)
        assert restored is room and player is second
        assert await engine.tick(room)
        assert room.state.tick == 4
        resumed = packet(room)["s"]
        assert resumed["elapsed"] == pytest.approx(start["elapsed"] + 0.2)
        assert resumed["seed"] == start["seed"]
        assert resumed["colony"]["crew"][0]["priorities"]["build"] == 5
        assert not room.state.actions
    finally:
        await engine.close()


@pytest.mark.parametrize("timeout", [True, False])
def test_abandon_or_expired_seat_ends_cooperation_without_a_winner(timeout):
    engine, manager, room, _ = expedition()
    first, second = room.players
    submit(manager, room, 0, "pick", look=1)
    if timeout:
        now = datetime.now(timezone.utc)
        second.connected = False
        manager.update_presence(room, now=now)
        manager.maintain(now=now + DISCONNECT_FORFEIT_GRACE)
    else:
        manager.abandon(room, second.id)
        assert second.left_room
        assert manager.active_room_for_account(second.account_id) is None
    assert room.phase == "finished"
    assert not room.winner_player_ids and not room.stats_eligible
    assert not second.disconnect_forfeited
    assert "合作探险已结束" in room.win_reason
    assert not engine.player_result(room, first)[2]
    assert not room.state.actions


async def test_recoverable_death_and_victory_can_continue_but_hardcore_death_ends(monkeypatch):
    simulate = AsyncMock(side_effect=[
        reply(panel="death"), reply(), reply(panel="victory", won=True),
        reply(won=True), reply(panel="death", dead=True),
    ])
    monkeypatch.setattr(deepwild, "simulate", simulate)
    engine, manager, room, _ = expedition()
    submit(manager, room, 0, "pick", look=0)
    assert await engine.tick(room)
    assert room.phase == "playing" and not await engine.tick(room)
    submit(manager, room, 1, "recover")
    assert await engine.tick(room)
    assert await engine.tick(room)
    assert room.phase == "playing" and room.state.won
    assert not await engine.tick(room)
    submit(manager, room, 1, "continue")
    assert await engine.tick(room)
    assert room.phase == "playing" and not room.state.panel
    engine, manager, room, _ = expedition(hard=True)
    submit(manager, room, 1, "pick", look=1)
    assert await engine.tick(room)
    assert room.phase == "finished" and not room.winner_player_ids
    assert not await engine.tick(room)


async def test_failure_retries_preserve_checkpoint_and_eventually_release_room(monkeypatch):
    simulate = AsyncMock(side_effect=[
        reply(), TimeoutError(), reply(packet="new"), {}, {}, {},
    ])
    monkeypatch.setattr(deepwild, "simulate", simulate)
    engine, manager, room, _ = expedition()
    submit(manager, room, 0, "pick", look=0)
    await engine.tick(room)
    submit(manager, room, 1, "speed", value=1)
    await engine.tick(room)
    assert room.state.tick == 1 and room.state.packet == "checkpoint"
    assert len(room.state.actions) == 1 and room.phase == "playing"
    await engine.tick(room)
    assert simulate.await_args_list[1] == simulate.await_args_list[2]
    assert room.state.tick == 2 and not room.state.actions
    for _ in range(deepwild.MAX_FAILURES):
        await engine.tick(room)
    assert room.phase == "finished"
    assert room.state.tick == 2 and room.state.packet == "new"
    assert not room.winner_player_ids


async def test_disconnect_during_a_step_discards_only_the_uncommitted_reply(monkeypatch):
    engine, manager, room, token = expedition()
    submit(manager, room, 0, "pick", look=0)

    async def interrupted(*args):
        room.players[1].connected = False
        return reply(packet="discarded", picks=[0, None, None, None], summary=None)

    monkeypatch.setattr(deepwild, "simulate", interrupted)
    assert not await engine.tick(room)
    assert room.state.tick == 0 and not room.state.packet
    assert room.state.picks == [None] * 4
    manager.resume(room.code, token, "b")
    simulate = AsyncMock(return_value=reply(picks=[0, None, None, None], summary=None))
    monkeypatch.setattr(deepwild, "simulate", simulate)
    assert await engine.tick(room)
    simulate.assert_awaited_once_with(
        room.operation_id, 0, room.state.seed, False, "", [[0, {"type": "pick", "look": 0}]]
    )
    assert room.state.tick == 1 and not room.state.actions


async def test_arcade_loop_awaits_one_simulation_step_before_publishing(monkeypatch):
    transport = ArcadeRealtime()
    rooms = transport.rooms
    room, first, _ = rooms.create_room("deepwild", "甲", "a")
    rooms.join_room(room.code, "deepwild", "乙", "b")
    rooms.start(room, first.id)
    submit(rooms, room, 0, "pick", look=1)
    simulate = AsyncMock(return_value=reply())
    monkeypatch.setattr(deepwild, "simulate", simulate)
    revision = room.revision

    async def frame(current):
        assert current is room
        assert current.state.tick == 1
        assert current.revision == revision + 1
        transport.closing = True

    monkeypatch.setattr(transport, "broadcast_realtime_frame", frame)
    await asyncio.wait_for(transport._run_realtime_game(room), timeout=2)
    simulate.assert_awaited_once_with(
        room.operation_id, 0, room.state.seed, False, "", [[0, {"type": "pick", "look": 1}]]
    )
