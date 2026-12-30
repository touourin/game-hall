import asyncio
import threading
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, Mock

import pytest

from backend.app.arcade.realtime import ArcadeRealtime


class MembershipServer:
    def __init__(self):
        self.sessions = {
            sid: {"account_id": "account-1", "player_name": "甲", "is_guest": False}
            for sid in ("a", "b")
        }
        self.emissions = []
        self.entered = []
        self.handlers = {}
        self.disconnect = AsyncMock()

    def on(self, name):
        return lambda handler: self.handlers.setdefault(name, handler)

    async def get_session(self, sid):
        return self.sessions[sid]

    async def save_session(self, sid, session):
        self.sessions[sid] = session

    async def enter_room(self, sid, channel):
        self.entered.append((sid, channel))

    async def leave_room(self, sid, channel):
        pass

    async def emit(self, event, data=None, **kwargs):
        self.emissions.append((event, deepcopy(data), kwargs))


@pytest.fixture
def runtime():
    rt = ArcadeRealtime()
    rt.sio = MembershipServer()
    rt.account_sids["account-1"] = {"a", "b"}
    return rt


def target(room, player):
    return {"game_id": room.operation_id, "room_code": room.code, "player_id": player.id, "round_number": room.round_number}


async def switch_target(runtime):
    status = await runtime.membership("a")
    member = status["membership"]
    return {
        "game_id": member["gameId"],
        "room_code": member["roomCode"],
        "player_id": member.get("playerId"),
        "spectator_id": member.get("spectatorId"),
        "round_number": member["roundNumber"],
        "membership_version": status["membershipVersion"],
        "abandon": member["mode"] == "player" and member["isActive"],
    }


async def test_switch_from_detached_lobby_moves_the_seat_and_unbinds_other_tabs(runtime):
    old = await runtime.create_room("a", {"game_key": "gomoku"})
    await runtime.active_room("b")
    await runtime.detach_room("a", target(*runtime.rooms.active_room_for_account("account-1")))
    new, _, _ = runtime.rooms.create_room("go", "乙", "account-2")
    request = {"game_key": "go", "room_code": new.code}
    assert (await runtime.join_room("a", request))["errorCode"] == "ACTIVE_ROOM"

    result = await runtime.join_room("a", {**request, "switch_from": await switch_target(runtime)})

    assert result["snapshot"]["roomCode"] == new.code
    assert old["roomCode"] not in runtime.rooms.rooms
    assert runtime.sio.sessions["a"]["arcade_room_code"] == new.code
    assert "arcade_room_code" not in runtime.sio.sessions["b"]
    assert (await runtime.membership("b"))["membership"]["roomCode"] == new.code
    assert [kw["to"] for event, _, kw in runtime.sio.emissions if event == "arcade:left"] == ["b"]


async def test_switch_validates_destination_before_forfeiting_and_records_once(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    _, opponent, _ = runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    await runtime.active_room("a")
    recorded = []
    runtime._persist_match = AsyncMock(side_effect=recorded.append)
    confirmed = await switch_target(runtime)
    full, _, _ = runtime.rooms.create_room("go", "丙", "account-3")
    runtime.rooms.join_room(full.code, "go", "丁", "account-4")
    failed = await runtime.join_room("a", {
        "game_key": "go", "room_code": full.code, "switch_from": confirmed,
    })
    assert "满员" in failed["error"]
    assert not (await runtime.create_room("a", {
        "game_key": "go", "options": {"firstPlayer": "invalid"}, "switch_from": confirmed,
    }))["ok"]
    assert room.phase == "playing" and not host.left_room
    assert runtime.sio.sessions["a"]["arcade_room_code"] == room.code
    assert recorded == []

    request = {"game_key": "hanoi", "request_id": "switch-once", "switch_from": confirmed}
    new = await runtime.create_room("a", request)
    assert new["membership"]["gameKey"] == "hanoi"
    assert (await runtime.create_room("a", request))["roomCode"] == new["roomCode"]
    assert host.left_room and room.winner_player_ids == [opponent.id]
    assert recorded == [room]
    assert (room.code, host.id) not in runtime.active_sids


async def test_stale_switch_cannot_abandon_a_started_game_or_a_replacement_seat(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    waiting = await switch_target(runtime)
    runtime.rooms.start(room, host.id)
    current = await switch_target(runtime)
    for invalid in (
        waiting, {**current, "membership_version": waiting["membership_version"]},
        {**current, "abandon": False}, {**current, "player_id": "another-seat"},
        {**current, "round_number": room.round_number + 1},
    ):
        result = await runtime.create_room("b", {"game_key": "go", "switch_from": invalid})
        assert result["errorCode"] == "ROOM_CHANGED"
        assert not host.left_room and room.phase == "playing"
    assert len(runtime.rooms.rooms) == 1


async def test_switch_out_of_a_solo_challenge_releases_it_only_on_success(runtime):
    room, host, _ = runtime.rooms.create_room("hanoi", "甲", "account-1")
    runtime.rooms.start(room, host.id)
    confirmed = await switch_target(runtime)
    result = await runtime.create_room("a", {"game_key": "go", "switch_from": confirmed})
    assert result["ok"] and room.code not in runtime.rooms.rooms
    late = await runtime.create_room("b", {"game_key": "gomoku", "switch_from": confirmed})
    assert late["errorCode"] == "ROOM_CHANGED"
    assert (await runtime.membership("a"))["membership"]["roomCode"] == result["roomCode"]


async def test_membership_query_does_not_attach_or_change_presence(runtime):
    room, player, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    player.connected = False
    result = await runtime.membership("b")
    assert result["membership"]["roomCode"] == room.code
    assert result["membership"]["phase"] == "lobby"
    assert player.connected is False
    assert runtime.sio.entered == []
    assert "arcade_room_code" not in runtime.sio.sessions["b"]


@pytest.mark.parametrize("playing", [False, True])
async def test_same_room_join_restores_original_seat_even_when_full_or_started(runtime, playing):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    if playing:
        runtime.rooms.start(room, host.id)
    result = await runtime.join_room("b", {"game_key": "gomoku", "room_code": room.code})
    assert result["ok"] is True
    assert result["playerId"] == host.id
    assert result["snapshot"]["self"]["id"] == host.id
    assert len(room.players) == 2


@pytest.mark.parametrize("action", ["leave_room", "abandon_room"])
async def test_exit_from_unbound_tab_releases_account_and_all_tabs(runtime, action):
    room, player, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    await runtime._bind_session("a", room, player.id)
    result = await getattr(runtime, action)("b", target(room, player))
    assert result == {"ok": True, "seatPreserved": False}
    assert runtime.rooms.active_room_for_account("account-1") is None
    assert "arcade_room_code" not in runtime.sio.sessions["a"]
    notified = {kw["to"] for event, _, kw in runtime.sio.emissions if event == "arcade:left"}
    assert notified == {"a", "b"}
    assert (await getattr(runtime, action)("b", target(room, player)))["ok"] is True


async def test_delayed_exit_cannot_release_a_new_room(runtime):
    old, player, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    old_target = target(old, player)
    await runtime.leave_room("a", old_target)
    new, current, _ = runtime.rooms.create_room("go", "甲", "account-1")
    result = await runtime.abandon_room("b", old_target)
    assert result["ok"] is False
    assert result["errorCode"] == "ROOM_CHANGED"
    assert runtime.rooms.active_room_for_account("account-1") == (new, current)


async def test_lobby_exit_does_not_become_forfeit_when_game_starts(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    old_target = target(room, host)
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    result = await runtime.leave_room("b", old_target)
    assert result["ok"] is False
    assert result["errorCode"] == "ROOM_CHANGED"
    assert room.phase == "playing"
    assert host.left_room is False


async def test_previous_round_confirmation_cannot_forfeit_new_round(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    old_target = target(room, host)
    room.round_number += 1
    result = await runtime.abandon_room("b", old_target)
    assert result["ok"] is False
    assert host.left_room is False


async def test_create_retry_reuses_room_and_does_not_recreate_after_exit(runtime):
    payload = {"game_key": "gomoku", "request_id": "lost-ack"}
    first, retry = await asyncio.gather(runtime.create_room("a", payload), runtime.create_room("b", payload))
    assert first["ok"] and retry["ok"]
    assert first["roomCode"] == retry["roomCode"]
    assert first["playerId"] == retry["playerId"]
    assert len(runtime.rooms.rooms) == 1
    room, player = runtime.rooms.active_room_for_account("account-1")
    await runtime.leave_room("a", target(room, player))
    assert (await runtime.create_room("b", payload))["errorCode"] == "ROOM_CHANGED"
    assert len(runtime.rooms.rooms) == 0


async def test_membership_push_reaches_already_open_tabs_after_read(runtime):
    await runtime.membership("b")
    result = await runtime.create_room("a", {"game_key": "gomoku"})
    notifications = [(data, kw["to"]) for event, data, kw in runtime.sio.emissions if event == "arcade:membership" and data["membership"]]
    assert {sid for _, sid in notifications} == {"a", "b"}
    assert all(data["membership"]["roomCode"] == result["roomCode"] for data, _ in notifications)
    assert "arcade_room_code" not in runtime.sio.sessions["b"]


async def test_abandoned_player_cannot_resume_original_seat(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    runtime._persist_match = AsyncMock()
    await runtime.abandon_room("a", target(room, host))
    result = await runtime.join_room("b", {"game_key": "gomoku", "room_code": room.code})
    assert result["ok"] is False
    assert host.left_room is True


async def test_stale_spectator_exit_cannot_release_a_player_seat(runtime):
    room, player, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    result = await runtime.leave_room("b", {"room_code": room.code, "spectator_id": "old-spectator"})
    assert result["errorCode"] == "ROOM_CHANGED"
    assert runtime.rooms.active_room_for_account("account-1") == (room, player)


async def test_player_restore_rejects_a_previous_spectator_target(runtime):
    room, player, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    result = await runtime.active_room(
        "b", {"room_code": room.code, "spectator_id": "old-spectator"}
    )
    assert result["errorCode"] == "ROOM_CHANGED"
    assert runtime.sio.entered == []
    assert runtime.rooms.active_room_for_account("account-1") == (room, player)


async def test_unexpected_handler_failure_acknowledges_error_instead_of_hanging(runtime):
    class HandlerServer:
        def on(self, name):
            def register(handler):
                self.handler = handler
            return register
    server = HandlerServer()
    runtime._session_is_current = AsyncMock(return_value=True)
    runtime._event_log_context = AsyncMock(return_value={"game_key": None, "room_code": None, "player_id": None, "account_id": "account-1", "action": None})
    runtime._bind_event(server, "arcade:action", AsyncMock(side_effect=RuntimeError("broken game view")))
    result = await server.handler("a", {})
    assert result["ok"] is False
    assert result["errorCode"] == "ROOM_OPERATION_FAILED"
    assert "broken game view" not in result["error"]


async def test_lobby_requires_explicit_readiness_and_last_tab_away_cancels_it(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "乙", "account-2")
    runtime.sio.sessions["host"] = {"account_id": host.account_id, "player_name": host.name}
    await runtime._bind_session("host", room, host.id)
    guest = await runtime.join_room("a", {
        "game_key": room.game_key, "room_code": room.code, "ready": True,
    })
    member = room.player(guest["playerId"])
    assert not guest["snapshot"]["players"][1]["ready"]
    assert not (await runtime.start_game("host", target(room, host)))["ok"]
    ready = {**target(room, member), "ready": True}
    assert not (await runtime.set_ready("host", {**target(room, host), "ready": True}))["ok"]
    assert not (await runtime.set_ready("a", {**ready, "ready": "false"}))["ok"]
    assert not member.ready
    assert (await runtime.set_ready("a", ready))["ok"]
    await runtime.active_room("b")
    await runtime.detach_room("a", target(room, member))
    assert member.ready and member.connected
    await runtime.detach_room("b", target(room, member))
    assert not member.ready and not member.connected
    assert not (await runtime.start_game("host", target(room, host)))["ok"]
    await runtime.active_room("a")
    assert not (await runtime.start_game("host", target(room, host)))["ok"]
    assert (await runtime.set_ready("a", ready))["ok"]
    runtime.rooms.update_options(room, host.id, {"firstPlayer": "host"})
    assert not member.ready
    assert not (await runtime.set_ready("a", ready))["ok"]
    assert (await runtime.set_ready("a", {**target(room, member), "ready": True}))["ok"]
    assert (await runtime.start_game("host", target(room, host)))["ok"]


async def test_end_table_reuses_round_number_but_not_previous_commands(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    _, other, _ = runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    await runtime.active_room("a")
    lobby = target(room, host)
    runtime.rooms.start(room, host.id)
    old = target(room, host)
    runtime.rooms.request_game_action(room, host.id, "end_table")
    runtime.rooms.resolve_game_request(room, other.id, True)
    assert not (await runtime.dissolve_room("a", lobby))["ok"]
    runtime.rooms.set_ready(room, other.id, True)
    runtime.rooms.start(room, host.id)
    assert room.round_number == old["round_number"] == 1
    assert old["game_id"] != room.game_id
    for stale in (old, {}, {"room_code": room.code, "player_id": host.id}):
        for command, data in [
            (runtime.abandon_room, {}), (runtime.detach_room, {}),
            (runtime.send_chat, {"content": "过期消息"}),
            (runtime.game_action, {"action": "resign"}),
        ]:
            assert (await command("a", {**stale, **data}))["errorCode"] == "ROOM_CHANGED"
    assert room.phase == "playing" and not host.left_room and host.connected
    assert not room.chat_messages


@pytest.mark.parametrize("failed_event", ["arcade:left", "arcade:snapshot", "arcade:lobby", "arcade:membership"])
async def test_committed_switch_survives_failed_notification(runtime, failed_event):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    await runtime.active_room("a")
    await runtime.active_room("b")
    recorded = []
    runtime._persist_match = AsyncMock(side_effect=recorded.append)
    request = {"game_key": "go", "request_id": "switch-02", "switch_from": await switch_target(runtime)}
    emit = runtime.sio.emit
    failures = []

    async def fail_once(event, *args, **kwargs):
        if event == failed_event and not failures:
            failures.append(event)
            raise RuntimeError("模拟通知失败")
        await emit(event, *args, **kwargs)

    runtime.sio.emit = fail_once
    new = await runtime.create_room("a", request)
    assert failures and new["ok"]
    assert runtime.sio.sessions["a"]["arcade_room_code"] == new["roomCode"]
    assert "arcade_room_code" not in runtime.sio.sessions["b"]
    assert (await runtime.create_room("a", request))["roomCode"] == new["roomCode"]
    assert recorded == [room] and len(runtime.rooms.rooms) == 2


async def test_watching_validates_destination_then_switches_without_losing_perspective_lock(runtime):
    first = await runtime.create_room("a", {"game_key": "hanoi"})
    source, player = runtime.rooms.active_room_for_account("account-1")
    runtime.rooms.start(source, player.id)
    room, host, _ = runtime.rooms.create_room("gomoku", "乙", "account-2")
    _, other, _ = runtime.rooms.join_room(room.code, "gomoku", "丙", "account-3")
    runtime.rooms.start(room, host.id)
    watch = {"game_key": room.game_key, "room_code": room.code, "target_id": host.id}
    assert (await runtime.inspect_watch_room("a", watch))["ok"]
    assert not (await runtime.watch_room("a", watch))["ok"]
    confirmed = await switch_target(runtime)
    assert not (await runtime.watch_room("a", {
        **watch, "target_id": "missing", "switch_from": confirmed,
    }))["ok"]
    assert (await runtime.membership("a"))["membership"]["roomCode"] == first["roomCode"]
    watched = await runtime.watch_room("a", {**watch, "switch_from": confirmed})
    assert watched["snapshot"]["viewer"]["mode"] == "spectator"
    assert source.code not in runtime.rooms.rooms
    assert (await runtime.watch_room("b", watch))["ok"]
    watching = await switch_target(runtime)
    assert not watching["abandon"]
    assert (await runtime.detach_room("b", watching))["ok"]
    assert (await runtime.membership("a"))["membership"]["spectatorId"] == watched["spectatorId"]

    assert not (await runtime.join_room("a", {**watch, "switch_from": watching}))["ok"]
    assert (await runtime.membership("a"))["membership"]["mode"] == "spectator"
    second, target_player, _ = runtime.rooms.create_room("hanoi", "丁", "account-4")
    runtime.rooms.start(second, target_player.id)
    new_watch = await runtime.watch_room("a", {
        "game_key": second.game_key, "room_code": second.code,
        "target_id": target_player.id, "switch_from": watching,
    })
    assert new_watch["membership"]["roomCode"] == second.code
    assert not runtime._room_spectators(room.code)
    assert not (await runtime.unwatch_room("a", watching))["ok"]
    change = await switch_target(runtime)
    locked = await runtime.watch_room("a", {
        **watch, "target_id": other.id, "switch_from": change,
    })
    assert "不能切换视角" in locked["error"]
    new = await runtime.create_room("a", {"game_key": "go", "switch_from": change})
    assert new["membership"]["mode"] == "player"
    assert not runtime.spectators and not runtime.watched_rooms
    assert runtime.sio.sessions["a"]["arcade_room_code"] == new["roomCode"]


async def test_failed_socket_binding_returns_committed_seat_and_can_retry(runtime):

    await runtime.create_room("a", {"game_key": "gomoku"})
    request = {
        "game_key": "go", "switch_from": await switch_target(runtime),
        "request_id": "one-switch",
    }
    runtime.sio.enter_room = AsyncMock(side_effect=[RuntimeError("绑定失败"), None])
    failed = await runtime.create_room("a", request)
    assert failed["errorCode"] == "ENTRY_COMMITTED"
    room, player = runtime.rooms.active_room_for_account("account-1")
    assert failed["membership"]["roomCode"] == room.code
    assert not player.connected
    recovered = await runtime.create_room("a", request)
    assert recovered["roomCode"] == room.code and recovered["playerId"] == player.id
    assert player.connected
    assert len(runtime.rooms.rooms) == 1


async def test_persisted_seats_restore_with_consent_reset_and_active_game_id_intact(runtime, monkeypatch):
    import pickle
    from backend.app import realtime

    old, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    runtime.rooms.join_room(old.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(old, host.id)
    runtime.rooms.abandon(old, host.id)
    waiting, owner, _ = runtime.rooms.create_room("go", "丙", "account-3")
    _, guest, _ = runtime.rooms.join_room(waiting.code, "go", "甲", "account-1")
    assert guest.ready
    active, solo, _ = runtime.rooms.create_room("hanoi", "丁", "account-4")
    runtime.rooms.start(active, solo.id)
    original_lobby = waiting.operation_id
    del waiting.lobby_id  # Rooms persisted before lobby IDs existed.
    saved = pickle.dumps({"arcade": runtime.rooms.rooms})
    restored = ArcadeRealtime()
    monkeypatch.setattr(realtime, "arcade_realtime", restored)
    monkeypatch.setattr(realtime.room_state_store, "load", AsyncMock(return_value=pickle.loads(saved)))
    monkeypatch.setattr(realtime.room_state_store, "save", AsyncMock())
    await realtime.restore_room_state()
    room, member = restored.rooms.active_room_for_account("account-1")
    assert room.code == waiting.code and room.operation_id != original_lobby
    assert not member.connected and not member.ready
    assert restored.rooms.active_room_for_account("account-4")[0].operation_id == active.game_id
    restored.rooms.kick(room, owner.id, member.id)
    assert restored.rooms.active_room_for_account("account-1") is None
    restored.rooms.dissolve(room, owner.id)
    assert restored.rooms.active_room_for_account("account-3") is None


async def test_departing_tab_cannot_readmit_an_offline_rematch_player(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "甲", "account-1")
    _, guest, _ = runtime.rooms.join_room(room.code, "gomoku", "乙", "account-2")
    runtime.rooms.start(room, host.id)
    room.finish("draw", [], "和棋")
    await runtime.active_room("a")
    runtime.rooms.restart(room, host.id)
    assert host.id in room.rematch_ready_ids
    await runtime.on_disconnect("a")
    runtime.rooms.restart(room, guest.id)
    assert host.id not in room.rematch_ready_ids and room.phase == "finished"


async def test_all_enabled_games_restore_active_seats_after_plugin_rediscovery(runtime, monkeypatch):
    from backend.app import realtime
    from backend.app.games.plugins import discover_game_plugins
    from backend.app.room_state import RedisRoomStateStore

    # Use the actual snapshot codec with an in-memory Redis transport.
    store = RedisRoomStateStore(None)
    store.client = AsyncMock()
    monkeypatch.setattr(realtime, "room_state_store", store)
    monkeypatch.setattr(realtime, "arcade_realtime", runtime)
    originals = {}
    for key, engine in runtime.engines.items():
        room, host, token = runtime.rooms.create_room(key, "房主", f"{key}-host")
        for index in range(1, engine.min_players):
            runtime.rooms.join_room(room.code, key, f"玩家{index}", f"{key}-{index}")
        runtime.rooms.start(room, host.id)
        originals[key] = (room.code, room.operation_id, host.id, token)

    discover_game_plugins()
    await realtime.persist_room_state()
    store.client.set.assert_awaited_once()
    store.client.get.return_value = store.client.set.await_args.args[1]
    restored = ArcadeRealtime()
    monkeypatch.setattr(realtime, "arcade_realtime", restored)
    await realtime.restore_room_state()
    assert len(restored.rooms.rooms) == len(originals)
    for key, (code, game_id, player_id, token) in originals.items():
        account_id = f"{key}-host"
        room, host = restored.rooms.active_room_for_account(account_id)
        assert room.code == code and host.id == player_id and not host.connected, key
        assert room.operation_id == game_id and restored.rooms.is_active(room), key
        restored.rooms.resume(code, token, account_id)
        snapshot = restored._entry_response(room, host.id)["snapshot"]
        assert snapshot["gameId"] == game_id and snapshot["self"]["id"] == player_id, key


async def test_offline_deadline_is_private_and_clears_detached_tabs(runtime):
    await runtime.create_room("a", {"game_key": "avalon"})
    room, host = runtime.rooms.active_room_for_account("account-1")
    await runtime.active_room("b")
    await runtime.detach_room("a", target(room, host))
    assert runtime.lobby_view() and room.all_humans_offline_since is None

    await runtime.on_connect("b", host.account_id)
    await runtime.on_disconnect("b")
    assert not runtime.lobby_view()
    public = [data for event, data, _ in runtime.sio.emissions if event == "arcade:lobby"]
    assert public[-1] == []
    member = (await runtime.membership("a"))["membership"]
    deadline = room.all_humans_offline_since + timedelta(minutes=3)
    assert member["offlineExpiresAt"] == deadline.isoformat()

    room.all_humans_offline_since -= timedelta(minutes=3)
    # A delayed sweep must not allow any entry path to revive a stale seat.
    assert not (await runtime.active_room("a"))["ok"]
    assert not (await runtime.join_room("a", {"room_code": room.code, "game_key": "avalon"}))["ok"]
    await runtime.maintain()
    updates = [
        data for event, data, kwargs in runtime.sio.emissions
        if event == "arcade:membership" and kwargs["to"] == "a"
    ]
    assert updates[-1]["membership"] is None
    assert (await runtime.create_room("a", {"game_key": "go"}))["ok"]


async def test_reconnect_holding_room_lock_wins_over_sweep(runtime, monkeypatch):
    room, host, token = runtime.rooms.create_room("gomoku", "甲", "account-1")
    host.connected = False
    runtime.rooms.update_presence(room)
    deadline = runtime.rooms.offline_expires_at(room)

    async def sweep_while_binding(sid, channel):
        assert room.lock.locked()
        assert runtime.rooms.maintain(now=deadline) == []

    monkeypatch.setattr(runtime.sio, "enter_room", sweep_while_binding)
    assert (await runtime.active_room("a"))["ok"]
    assert host.connected and runtime.rooms.offline_expires_at(room) is None
    assert runtime.rooms.maintain(now=deadline) == []

    await runtime.detach_room("a", target(room, host))
    room.all_humans_offline_since -= timedelta(minutes=3)
    response = await runtime.resume_room("a", {"room_code": room.code, "token": token})
    assert not response["ok"] and "到期" in response["error"]
    assert not host.connected


async def test_spectators_cannot_keep_a_match_alive_or_join_a_suspended_match(runtime):
    room, host, _ = runtime.rooms.create_room("gomoku", "乙", "account-2")
    _, other, _ = runtime.rooms.join_room(room.code, "gomoku", "丙", "account-3")
    runtime.rooms.start(room, host.id)
    watch = {"game_key": room.game_key, "room_code": room.code, "target_id": host.id}
    assert (await runtime.watch_room("a", watch))["ok"]
    runtime.sio.sessions["c"] = {"account_id": "visitor", "player_name": "丁"}
    host.connected = other.connected = False
    runtime.rooms.update_presence(room)
    assert not runtime.lobby_view()
    assert not (await runtime.inspect_watch_room("c", watch))["ok"]
    assert not (await runtime.watch_room("c", watch))["ok"]
    runtime._check_spectator_frame_rate(room.code, host.id)
    runtime._check_realtime_input_rate(room.code, host.id)
    recorded = []
    runtime._persist_match = AsyncMock(side_effect=recorded.append)
    room.all_humans_offline_since -= timedelta(minutes=10)
    await runtime.maintain()

    assert not recorded and room.winner is None
    assert not runtime.spectators and not runtime.watched_rooms
    assert not runtime.watch_target_locks and not runtime.spectator_sids
    assert not runtime.spectator_frame_times and not runtime.realtime_input_times
    assert "arcade_room_code" not in runtime.sio.sessions["a"]
    assert (await runtime.membership("a"))["membership"] is None
    assert any(event == "arcade:watch:ended" for event, *_ in runtime.sio.emissions)


async def test_restart_prunes_expired_sessions_and_preserves_remaining_time(runtime, monkeypatch):
    import pickle
    from backend.app import realtime
    from backend.app.room_state import RedisRoomStateStore

    old, first, _ = runtime.rooms.create_room("avalon", "甲", "account-1")
    saved, second, _ = runtime.rooms.create_room("hanoi", "乙", "account-2")
    runtime.rooms.start(saved, second.id)
    first.connected = second.connected = False
    now = datetime.now(timezone.utc)
    runtime.rooms.update_presence(old, now=now - timedelta(minutes=4))
    runtime.rooms.update_presence(saved, now=now - timedelta(minutes=25))
    old.cleanup_ready = True  # Legacy Redis snapshot.
    store = RedisRoomStateStore(None)
    store.client = AsyncMock()
    store.client.get.return_value = pickle.dumps({"version": 1, "arcade": runtime.rooms.rooms})
    monkeypatch.setattr(realtime, "room_state_store", store)
    monkeypatch.setattr(realtime, "arcade_realtime", runtime)
    await realtime.restore_room_state()

    assert runtime.rooms.active_room_for_account(first.account_id) is None
    restored, _ = runtime.rooms.active_room_for_account(second.account_id)
    assert runtime.rooms.offline_expires_at(restored) == now + timedelta(minutes=5)
    assert list(pickle.loads(store.client.set.await_args.args[1])["arcade"]) == [saved.code]


async def test_all_enabled_games_suspend_while_empty_and_expire_without_results(runtime):
    start = datetime.now(timezone.utc)
    solo = set()
    for key, engine in runtime.engines.items():
        room, host, _ = runtime.rooms.create_room(key, "房主", f"{key}-host")
        for index in range(1, engine.min_players):
            runtime.rooms.join_room(room.code, key, f"玩家{index}", f"{key}-{index}")
        runtime.rooms.start(room, host.id)
        for member in room.players:
            member.connected = False
        runtime.rooms.update_presence(room, now=start)
        if engine.max_players == 1:
            solo.add(room.code)
    await runtime.resume_bot_turns()
    await runtime.resume_realtime_games()
    assert not runtime.bot_tasks and not runtime.realtime_tasks
    assert not runtime.lobby_view()
    assert runtime.rooms.maintain(now=start + timedelta(minutes=9, seconds=59)) == []
    multiplayer = runtime.rooms.maintain(now=start + timedelta(minutes=10))
    assert set(runtime.rooms.rooms) == solo
    single = runtime.rooms.maintain(now=start + timedelta(minutes=30))
    assert not runtime.rooms.rooms
    for room in multiplayer + single:
        assert not room.recorded and room.winner is None and room.ended_at is None
        assert all(runtime.rooms.active_room_for_account(p.account_id) is None for p in room.players)


async def test_failing_disconnect_handler_cannot_block_expiry(runtime, monkeypatch, caplog):
    manager = runtime.rooms
    playing, host, _ = manager.create_room("gomoku", "甲", "account-1")
    _, opponent, _ = manager.join_room(playing.code, playing.game_key, "乙", "account-2")
    manager.start(playing, host.id)
    waiting, owner, _ = manager.create_room("avalon", "丙", "account-3")
    past = datetime.now(timezone.utc) - timedelta(minutes=11)
    opponent.connected = owner.connected = False
    manager.update_presence(playing, now=past)
    manager.update_presence(waiting, now=past)

    def fail(room, player):
        raise RuntimeError("failed disconnect handler")

    monkeypatch.setattr(manager, "_forfeit_disconnected_player", fail)
    await runtime.maintain()
    assert "Room maintenance failed" in caplog.text
    assert waiting.code not in manager.rooms and playing.code in manager.rooms
    assert manager.active_room_for_account(owner.account_id) is None


async def test_realtime_clock_pauses_without_humans_and_resumes_on_reentry(runtime):
    room, host, _ = runtime.rooms.create_room("pixel_push", "甲", "account-1")
    _, other, _ = runtime.rooms.join_room(room.code, room.game_key, "乙", "account-2")
    runtime.rooms.start(room, host.id)
    other.connected = False
    try:
        await runtime.active_room("a")
        running = runtime.realtime_tasks[room.code]
        await runtime.detach_room("a", target(room, host))
        paused_at = room.state.tick
        await asyncio.wait_for(running, timeout=1)
        assert room.state.tick == paused_at
        assert room.code not in runtime.realtime_tasks
        await runtime.active_room("a")
        assert room.code in runtime.realtime_tasks
        async with asyncio.timeout(1):
            while room.state.tick == paused_at:
                await asyncio.sleep(0.01)
    finally:
        await runtime.close()


@pytest.fixture
def bound(runtime, monkeypatch):
    store = Mock()
    store.session_is_active.return_value = True
    monkeypatch.setattr("backend.app.arcade.realtime.account_store", lambda: store)
    runtime.bind(runtime.sio)
    for sid, session in runtime.sio.sessions.items():
        runtime.sid_accounts[sid] = session["account_id"]
        session["account_session_hash"] = "hash"
    return runtime, store, runtime.sio.handlers


async def test_slow_token_check_cannot_block_another_room_and_stale_result_is_rejected(bound):
    rt, store, handlers = bound
    rt.sio.sessions["b"].update(account_id="other", player_name="乙")
    rt.sid_accounts["b"] = "other"
    rt.account_sids["account-1"].discard("b")
    rt.account_sids["other"].add("b")
    for sid in ("a", "b"):
        assert (await rt.create_room(sid, {"game_key": "gomoku"}))["ok"]
    loop = asyncio.get_running_loop()
    started = asyncio.Event()
    release = threading.Event()

    def check(account_id, _token):
        if account_id == "account-1":
            loop.call_soon_threadsafe(started.set)
            assert release.wait(3)
        return True

    store.session_is_active.side_effect = check
    room, player = rt.rooms.active_room_for_account("account-1")
    chat = handlers["arcade:chat"]
    waiting = asyncio.create_task(chat("a", {**target(room, player), "content": "旧会话"}))
    try:
        await asyncio.wait_for(started.wait(), 2)
        other = rt.rooms.active_room_for_account("other")
        result = await asyncio.wait_for(chat("b", {**target(*other), "content": "正常操作"}), 2)
        assert result["ok"] and not waiting.done()
        await rt.replace_account_session("account-1")
    finally:
        release.set()
    assert (await waiting)["sessionReplaced"]
    assert not room.chat_messages


async def test_room_lock_waiter_must_revalidate_after_another_login(bound):
    rt, store, handlers = bound
    await rt.create_room("a", {"game_key": "gomoku"})
    room, player = rt.rooms.active_room_for_account("account-1")
    reached = asyncio.Event()
    original = rt._context

    async def context(sid):
        result = await original(sid)
        reached.set()
        return result

    rt._context = context
    async with room.lock:
        pending = asyncio.create_task(
            handlers["arcade:chat"]("a", {**target(room, player), "content": "已失效"})
        )
        await asyncio.wait_for(reached.wait(), 2)
        store.session_is_active.return_value = False
    assert (await pending)["sessionReplaced"]
    assert not room.chat_messages


async def test_two_tabs_cannot_move_one_seat_twice(bound):
    rt, _, handlers = bound
    await rt.create_room("a", {"game_key": "gomoku"})
    original = await switch_target(rt)
    destinations = [rt.rooms.create_room("go", "乙", f"user-{sid}")[0] for sid in ("a", "b")]
    results = await asyncio.gather(*(
        handlers["arcade:join"](sid, {
            "game_key": "go", "room_code": room.code, "switch_from": original,
        }) for sid, room in zip(("a", "b"), destinations)
    ))
    assert sum(result["ok"] for result in results) == 1
    active = [(r, p) for r in rt.rooms.rooms.values() for p in r.human_players
              if p.account_id == "account-1"]
    assert active == [rt.rooms.active_room_for_account("account-1")]


@pytest.mark.parametrize("custom", [False, True])
async def test_match_workers_use_detached_data_and_never_acknowledge_failed_writes(bound, custom):
    rt, store, _ = bound
    room, host, _ = rt.rooms.create_room("gomoku", "甲", "one")
    rt.rooms.join_room(room.code, "gomoku", "乙", "two")
    rt.rooms.start(room, host.id)
    room.finish("black", [host.id], "test")
    owner = threading.get_ident()
    seen = []

    def persist(*args, **kwargs):
        seen.append(threading.get_ident())
        if custom:
            args[0].name = "modified"
        else:
            kwargs["details"]["options"].clear()
        if len(seen) == 1:
            raise OSError("synthetic database error")
        return True

    if custom:
        rt.engines["gomoku"].persist_match = persist
    else:
        store.record_game_match.side_effect = persist
    await rt._persist_match(room)
    assert not room.recorded and room.options and room.name != "modified"
    await rt._persist_match(room)
    await rt._persist_match(room)
    assert room.recorded and len(seen) == 2 and owner not in seen


async def test_realtime_save_conflict_keeps_seats_and_loads_only_the_authorized_pair(
    bound, tmp_path, monkeypatch,
):
    import shutil

    from backend.app.accounts import AccountStore
    from backend.app.games.deepwild.saves import DeepwildSaves

    if not shutil.which("node"):
        pytest.skip("Node.js required")
    rt, _, handlers = bound
    rt.schedule_realtime_game = Mock()
    rt.sio.sessions["b"].update(account_id="other", player_name="乙")
    rt.sid_accounts["b"] = "other"
    rt.account_sids["account-1"].discard("b")
    rt.account_sids["other"].add("b")
    accounts = AccountStore(tmp_path / "test.sqlite")
    accounts.initialize()
    engine = rt.engines["deepwild"]
    saves = engine.saves = DeepwildSaves(accounts.engine)
    owner = threading.get_ident()
    calls = []

    def observe(operation):
        def call(*args, **kwargs):
            calls.append(threading.get_ident())
            return operation(*args, **kwargs)
        return call

    original_get = saves.get
    monkeypatch.setattr(saves, "get", observe(saves.get))
    monkeypatch.setattr(saves, "write", observe(saves.write))
    try:
        room, host, _ = rt.rooms.create_room("deepwild", "甲", "account-1")
        rt.rooms.join_room(room.code, "deepwild", "乙", "other")
        rt.rooms.start(room, host.id)
        await rt._bind_session("a", room, host.id)
        for slot in range(4):
            rt.rooms.act(room, room.players[slot % 2].id, "command", {"type": "pick", "look": slot})
        for player in room.players:
            rt.rooms.act(room, player.id, "command", {"type": "launch"})
        assert await engine.tick(room)
        key = room.state.progress.id
        assert await engine.tick(room)
        target_a = target(room, host)
        save = {**target_a, "action": "save"}
        assert (await handlers["arcade:action"]("a", save))["ok"]
        assert original_get(key, "other")["version"] == 2
        assert await engine.tick(room)
        room.state.progress.version = 1
        assert not (await handlers["arcade:action"]("a", save))["ok"]
        assert not (await handlers["arcade:abandon"]("a", target_a))["ok"]
        assert room.phase == "playing" and not host.left_room
        assert original_get(key, "other")["version"] == 2
        room.state.progress.version = 2
        assert (await handlers["arcade:abandon"]("a", target_a))["ok"]
        assert original_get(key, "other")["version"] == 3
        rt.rooms.leave(room, room.players[-1].id)
        response = await handlers["arcade:create"]("a", {
            "game_key": "deepwild", "options": {"saveId": key},
        })
        loaded = rt.rooms.get_room(response["roomCode"])
        assert not loaded.listed
        rt.rooms.join_room(loaded.code, "deepwild", "乙", "other")
        assert (await handlers["arcade:start"]("a", target(loaded, loaded.host)))["ok"]
        assert loaded.state.packet == original_get(key, "other")["packet"]
        assert len(calls) >= 7 and owner not in calls
    finally:
        await engine.close()
        accounts.dispose()
