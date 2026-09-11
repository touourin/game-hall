import asyncio
from copy import deepcopy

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
    return {"room_code": room.code, "player_id": player.id, "round_number": room.round_number}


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
    runtime._record_room = lambda room: None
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
    from unittest.mock import AsyncMock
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
