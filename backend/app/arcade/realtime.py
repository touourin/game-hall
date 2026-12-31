from __future__ import annotations

import asyncio
import copy
import inspect
import json
import logging
import secrets
from collections import Counter, OrderedDict, defaultdict, deque
from collections.abc import AsyncIterator, Awaitable
from contextlib import asynccontextmanager, nullcontext
from dataclasses import asdict, is_dataclass
from functools import wraps
from typing import Any
from weakref import WeakValueDictionary

import socketio
from pydantic import BaseModel, Field, ValidationError

from backend.app.accounts import account_store
from backend.app.db_async import run_db
from backend.app.games.registry import build_engine_registry, game_registration
from backend.app.logging_config import bind_game_context, reset_game_context
from backend.app.release_control import PAUSED, ReleaseControl

from .admission import can_invite_friends, watch_restriction
from .models import ArcadeGameRequestKind, ArcadePlayer, ArcadeRoom, ArcadeSpectator
from .persistent import PersistentHub
from .rooms import (
    ACTION_ERRORS,
    ActiveRoomError,
    ArcadeRoomError,
    ArcadeRoomManager,
)
from .views import (
    build_lobby_room_view,
    build_lobby_view,
    build_room_view,
    build_spectator_room_view,
)


logger = logging.getLogger(__name__)
INFO_SOCKET_EVENTS = {
    "arcade:abandon",
    "arcade:active",
    "arcade:create",
    "arcade:detach",
    "arcade:dissolve",
    "arcade:join",
    "arcade:kick",
    "arcade:leave",
    "arcade:restart",
    "arcade:resume",
    "arcade:rules:update",
    "arcade:start",
    "arcade:unwatch",
    "arcade:watch",
}
MAX_SPECTATOR_FRAME_BYTES = 64 * 1024
MAX_SPECTATOR_FRAMES_PER_SECOND = 20
ACCOUNT_MEMBERSHIP_EVENTS = {
    "arcade:create",
    "arcade:join",
    "arcade:active",
    "arcade:resume",
    "arcade:leave",
    "arcade:abandon",
    "arcade:detach",
    "arcade:watch",
    "arcade:unwatch",
}


class MembershipTarget(BaseModel):
    # Reconnect may specify just the seat. Mutations require the complete target.
    room_code: str | None = Field(default=None, min_length=4, max_length=8)
    player_id: str | None = Field(default=None, min_length=1, max_length=64)
    spectator_id: str | None = Field(default=None, min_length=1, max_length=64)
    game_id: str | None = Field(default=None, min_length=1, max_length=128)
    round_number: int | None = Field(default=None, ge=0)


class RoomSwitch(MembershipTarget):
    round_number: int = Field(ge=0)
    membership_version: int = Field(ge=0)
    abandon: bool = Field(strict=True)


class ReadyPayload(BaseModel):
    ready: bool = Field(strict=True)


class CreatePayload(BaseModel):
    game_key: str = Field(min_length=1, max_length=32)
    room_name: str | None = Field(default=None, max_length=64)
    options: dict[str, Any] = Field(default_factory=dict)
    request_id: str | None = Field(default=None, min_length=1, max_length=64)
    switch_from: RoomSwitch | None = None


class JoinPayload(CreatePayload):
    room_code: str = Field(min_length=4, max_length=8)


class ResumePayload(BaseModel):
    room_code: str = Field(min_length=4, max_length=8)
    token: str = Field(min_length=16, max_length=128)


class RoomCodePayload(BaseModel):
    room_code: str = Field(min_length=4, max_length=8)


class StaleSessionError(Exception):
    pass


class MembershipChangedError(ArcadeRoomError):
    pass


class WatchInspectPayload(RoomCodePayload):
    game_key: str = Field(min_length=1, max_length=32)


class WatchPayload(WatchInspectPayload):
    switch_from: RoomSwitch | None = None
    target_id: str = Field(min_length=1, max_length=64)


class ActionPayload(BaseModel):
    # Keep enough room for legacy game actions that shipped before individual
    # games standardized on shorter wire names. Existing browser tabs may keep
    # sending those names during a rolling deployment.
    action: str = Field(min_length=1, max_length=64)
    payload: dict[str, Any] = Field(default_factory=dict)


class RealtimeInputPayload(BaseModel):
    sequence: int = Field(ge=0, le=2_147_483_647)
    input_mask: int = Field(ge=0, le=2_147_483_647)


class SpectatorFramePayload(BaseModel):
    sequence: int = Field(ge=0, le=2_147_483_647)
    state: dict[str, Any] = Field(default_factory=dict)


class TargetPayload(BaseModel):
    target_id: str = Field(min_length=1, max_length=64)


class ChatPayload(BaseModel):
    content: str = Field(min_length=1, max_length=300)


class GameRequestPayload(BaseModel):
    kind: ArcadeGameRequestKind


class ResolveRequestPayload(BaseModel):
    accept: bool


class RulesPayload(BaseModel):
    options: dict[str, Any] = Field(default_factory=dict)


def error_response(error: Exception) -> dict[str, Any]:
    detail = (
        "validation error"
        if isinstance(error, ValidationError)
        else str(error)
    )
    logger.warning(
        "Arcade realtime request rejected: %s",
        detail,
        extra={
            "error_type": type(error).__name__,
            "event": "socket.rejected",
        },
    )
    if isinstance(error, ValidationError):
        return {"ok": False, "error": "提交的数据格式不正确"}
    if isinstance(error, ActiveRoomError):
        return {
            "ok": False,
            "errorCode": "ACTIVE_ROOM",
            "error": str(error),
            "roomCode": error.room_code,
            "gameKey": error.game_key,
            "activeRoom": True,
        }
    if isinstance(error, MembershipChangedError):
        return {"ok": False, "error": str(error), "errorCode": "ROOM_CHANGED"}
    if isinstance(error, KeyError):
        return {
            "ok": False, "errorCode": "ROOM_OPERATION_FAILED",
            "error": "房间数据暂时无法加载，请重试；也可以返回大厅或退出房间。",
        }
    return {"ok": False, "error": str(error)}


class ArcadeRealtime:
    def __init__(self) -> None:
        self.engines = build_engine_registry()
        self.engines["deepwild"].async_storage = True
        self.rooms = ArcadeRoomManager(self.engines)
        self.persistent = PersistentHub()
        self.active_sids: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.spectator_sids: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.spectators: dict[tuple[str, str], ArcadeSpectator] = {}
        self.watched_rooms: dict[str, str] = {}
        self.watch_target_locks: dict[tuple[str, str, str], str] = {}
        self.account_sids: dict[str, set[str]] = defaultdict(set)
        self.sid_accounts: dict[str, str] = {}
        self.account_locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()
        self.event_locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()
        self.membership_states: dict[str, dict[str, Any]] = {}
        self.membership_broadcast_versions: dict[str, int] = {}
        self.membership_version = 0
        self.created_requests: OrderedDict[tuple[str, str], tuple[str, str, str]] = OrderedDict()
        self.sio: socketio.AsyncServer | None = None
        self.logger = logger
        self.bot_tasks: dict[str, asyncio.Task[None]] = {}
        self.bot_rerun_requested: set[str] = set()
        self.realtime_tasks: dict[str, asyncio.Task[None]] = {}
        self.realtime_input_times: dict[
            tuple[str, str], deque[float]
        ] = defaultdict(deque)
        self.spectator_frame_times: dict[
            tuple[str, str], deque[float]
        ] = defaultdict(deque)
        self.closing = False
        self.release = ReleaseControl(self)

    def bind(self, sio: socketio.AsyncServer) -> None:
        self.sio = sio
        self._bind_event(sio, "persistent:request", self.persistent_request)
        self._bind_event(sio, "arcade:create", self.create_room)
        self._bind_event(sio, "arcade:join", self.join_room)
        self._bind_event(sio, "arcade:active", self.active_room)
        self._bind_event(sio, "arcade:membership", self.membership)
        self._bind_event(sio, "arcade:resume", self.resume_room)
        self._bind_event(sio, "arcade:watch:inspect", self.inspect_watch_room)
        self._bind_event(sio, "arcade:watch", self.watch_room)
        self._bind_event(sio, "arcade:unwatch", self.unwatch_room)
        self._bind_event(sio, "arcade:detach", self.detach_room)
        self._bind_event(sio, "arcade:leave", self.leave_room)
        self._bind_event(sio, "arcade:abandon", self.abandon_room)
        self._bind_event(sio, "arcade:ready", self.set_ready)
        self._bind_event(sio, "arcade:start", self.start_game)
        self._bind_event(sio, "arcade:action", self.game_action)
        self._bind_event(sio, "arcade:input", self.realtime_input)
        self._bind_event(
            sio, "arcade:spectator:frame", self.spectator_frame
        )
        self._bind_event(sio, "arcade:restart", self.restart_game)
        self._bind_event(sio, "arcade:kick", self.kick_player)
        self._bind_event(sio, "arcade:dissolve", self.dissolve_room)
        self._bind_event(sio, "arcade:chat", self.send_chat)
        self._bind_event(
            sio, "arcade:request", self.request_game_action
        )
        self._bind_event(
            sio, "arcade:request:resolve", self.resolve_game_request
        )
        self._bind_event(
            sio, "arcade:rules:update", self.update_rules
        )
        self._bind_event(sio, "arcade:list", self.list_rooms)

    async def persistent_request(self, sid: str, raw: Any) -> dict:
        return await self.persistent.request(self._server, sid, raw, self.sid_accounts)

    def _bind_event(self, sio, event_name: str, handler) -> None:
        @wraps(handler)
        async def logged_handler(sid: str, *args):
            raw_data = args[0] if args else None
            context = await self._event_log_context(sid, raw_data)
            tokens = bind_game_context(
                game_key=context["game_key"],
                room_code=context["room_code"],
                socket_event=event_name,
                player_id=context["player_id"],
                account_id=context["account_id"],
                action=context["action"],
            )
            try:
                # Preserve input order across asynchronous token checks. Seat
                # changes also serialize across every tab of the same account.
                account_id = self.sid_accounts.get(sid) or context["account_id"]
                seat_lock = (
                    self.account_locks.setdefault(str(account_id), asyncio.Lock())
                    if event_name in ACCOUNT_MEMBERSHIP_EVENTS else nullcontext()
                )
                async with self.event_locks.setdefault(sid, asyncio.Lock()), seat_lock:
                    if not await self._session_is_current(sid):
                        raise StaleSessionError
                    response = await handler(sid, *args)
                if isinstance(response, dict) and response.get("ok"):
                    room_code = response.get("roomCode") or context[
                        "room_code"
                    ]
                    self.logger.log(
                        logging.INFO
                        if event_name in INFO_SOCKET_EVENTS
                        else logging.DEBUG,
                        "Arcade socket event completed",
                        extra={
                            "event": "socket.completed",
                            "game_key": context["game_key"],
                            "player_id": response.get("playerId")
                            or context["player_id"],
                            "room_code": room_code,
                            "socket_event": event_name,
                        },
                    )
                return response
            except StaleSessionError:
                return await self._reject_stale_session(sid)
            except Exception:
                self.logger.exception(
                    "Unhandled arcade socket event",
                    extra={"event": "socket.unhandled"},
                )
                # A failed game projection must not leave the caller waiting
                # forever for an acknowledgement. Account membership and exit
                # remain available independently of game rendering.
                return {
                    "ok": False,
                    "errorCode": "ROOM_OPERATION_FAILED",
                    "error": "房间操作暂时无法完成，请重试；也可以返回大厅或退出房间。",
                }
            finally:
                reset_game_context(tokens)

        @wraps(handler)
        async def admitted(sid: str, *args):
            with self.release.operation(background=event_name in {"arcade:list", "arcade:membership"}) as accepted:
                if not accepted:
                    return PAUSED.copy()
                return await logged_handler(sid, *args)

        sio.on(event_name)(admitted)

    async def _event_log_context(
        self, sid: str, raw_data: Any
    ) -> dict[str, str | None]:
        data = raw_data if isinstance(raw_data, dict) else {}
        game_key = data.get("game_key")
        room_code = data.get("room_code")
        action = data.get("action")
        player_id = None
        account_id = None
        try:
            session = await self._server.get_session(sid)
            room_code = session.get("arcade_room_code") or room_code
            player_id = session.get("arcade_player_id") or session.get(
                "arcade_spectator_id"
            )
            account_id = session.get("account_id")
        except (KeyError, TypeError):
            pass
        normalized_code = (
            str(room_code).strip().upper() if room_code else None
        )
        room = self.rooms.rooms.get(normalized_code or "")
        if room is not None:
            game_key = room.game_key
            normalized_code = room.code
        return {
            "game_key": str(game_key) if game_key else None,
            "room_code": normalized_code,
            "player_id": str(player_id) if player_id else None,
            "account_id": str(account_id) if account_id else None,
            "action": str(action) if action else None,
        }

    async def on_connect(self, sid: str, account_id: str) -> None:
        self.account_sids[account_id].add(sid)
        self.sid_accounts[sid] = account_id
        await self._server.emit("arcade:lobby", self.lobby_view(), to=sid)

    async def replace_account_session(self, account_id: str) -> int:
        """Invalidate every socket from the account's previous login."""
        # Revoke in memory before any notification can yield to queued events.
        target_sids = list(self.account_sids.pop(account_id, ()))
        for sid in target_sids:
            self.sid_accounts.pop(sid, None)
        if not target_sids:
            return 0
        payload = {
            "message": "账号已在其他设备登录，请重新登录",
        }
        for target_sid in target_sids:
            await self._server.emit(
                "account:replaced",
                payload,
                to=target_sid,
            )
        for target_sid in target_sids:
            await self._server.disconnect(target_sid)
        self.logger.info(
            "Previous account socket session disconnected",
            extra={
                "account_id": account_id,
                "connection_count": len(target_sids),
                "event": "account.session_connections_revoked",
            },
        )
        return len(target_sids)

    async def on_disconnect(self, sid: str) -> None:
        account_id = self.sid_accounts.pop(sid, None)
        if sid in self.persistent.connections:
            await self.persistent.close(self._server, sid)
        if account_id is not None:
            self.account_sids[account_id].discard(sid)
            if not self.account_sids[account_id]:
                self.account_sids.pop(account_id, None)
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            return
        if session.get("arcade_role") == "spectator":
            await self._disconnect_spectator(sid, session)
            return
        try:
            room, player = await self._context(sid)
        except (ArcadeRoomError, KeyError, TypeError):
            return
        key = (room.code, player.id)
        self.active_sids[key].discard(sid)
        if not self.active_sids[key]:
            self.active_sids.pop(key, None)
            player.connected = False
            room.revision += 1
            self.rooms.update_presence(room)
            if room.game_key == "deepwild":
                async with room.lock:
                    await self.engines["deepwild"].checkpoint_async(room)
            await self._notify(self.broadcast_room(room))
            await self.broadcast_lobby()

    async def active_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            target = MembershipTarget.model_validate(raw_data or {})
            identity = await self._identity(sid)
            active = self.rooms.active_room_for_account(identity["id"])
            if active is None:
                return {**self._membership_response(identity["id"]), "activeRoom": False}
            room, player = active
            async with self._room_lock(sid, room):
                self._check_membership_target(target, room, player_id=player.id, restoring=True)
                player.name = identity["player_name"]
                player.avatar_url = identity["avatar_url"]
                player.is_guest = identity["is_guest"]
            return await self._complete_entry(sid, room, player)
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    def _membership_summary(self, account_id: str) -> dict[str, Any] | None:
        active = self.rooms.active_room_for_account(account_id)
        if active is not None:
            room, player = active
            expires_at = self.rooms.offline_expires_at(room)
            member = {
                "mode": "player",
                "playerId": player.id,
                "offlineExpiresAt": expires_at.isoformat() if expires_at else None,
                "canInviteFriends": can_invite_friends(
                    room, player, self.engines[room.game_key].max_players
                ),
            }
        else:
            watched = self._spectator_for_account(account_id)
            if watched is None or watched[0] not in self.rooms.rooms:
                return None
            room = self.rooms.rooms[watched[0]]
            spectator = watched[1]
            member = {
                "mode": "spectator",
                "spectatorId": spectator.id,
                "targetPlayerId": spectator.target_player_id,
            }
        engine = self.engines[room.game_key]
        return {
            **member,
            "roomCode": room.code,
            "gameKey": room.game_key,
            "gameName": engine.name,
            "roomName": room.name,
            "phase": room.phase,
            "gameId": room.operation_id,
            "roundNumber": room.round_number,
            "isActive": self.rooms.is_active(room),
            "isSolo": engine.max_players == 1,
        }

    def _membership_response(self, account_id: str) -> dict[str, Any]:
        member = self._membership_summary(account_id)
        previous = self.membership_states.get(account_id)
        if previous is None or previous["membership"] != member:
            self.membership_version += 1
            previous = {
                "ok": True,
                "membership": member,
                "membershipVersion": self.membership_version,
            }
            self.membership_states[account_id] = previous
        return previous

    async def membership(self, sid: str, raw_data: Any = None) -> dict[str, Any]:
        """Read account occupancy without attaching a tab or changing presence."""
        try:
            identity = await self._identity(sid)
            return self._membership_response(identity["id"])
        except ACTION_ERRORS as error:
            return error_response(error)

    async def _broadcast_memberships(
        self, account_ids: set[str] | None = None
    ) -> None:
        recipients = tuple(self.account_sids) if account_ids is None else account_ids
        for account_id in recipients:
            sids = self.account_sids.get(account_id)
            if not sids:
                continue
            current = self._membership_response(account_id)
            version = current["membershipVersion"]
            if version == self.membership_broadcast_versions.get(account_id):
                continue
            sent = True
            for sid in tuple(sids):
                if not await self._notify(self._server.emit("arcade:membership", current, to=sid)):
                    sent = False
            if sent:
                self.membership_broadcast_versions[account_id] = version

    async def _notify(self, notification: Awaitable[Any]) -> bool:
        """A transport failure cannot roll back a committed seat or game result."""
        try:
            await notification
            return True
        except Exception:
            self.logger.exception("Room notification failed", extra={"event": "room.notification_failed"})
            return False

    def _check_membership_target(
        self,
        target: MembershipTarget,
        room: ArcadeRoom,
        *,
        player_id: str | None = None,
        spectator_id: str | None = None,
        restoring: bool = False,
    ) -> None:
        if (
            self.rooms.rooms.get(room.code) is not room
            or (not restoring and not (
                target.room_code and target.game_id and (target.player_id or target.spectator_id)
            ))
            or (target.room_code is not None and target.room_code.upper() != room.code)
            or (target.player_id is not None and target.player_id != player_id)
            or (target.spectator_id is not None and target.spectator_id != spectator_id)
            or (target.game_id is not None and target.game_id != room.operation_id)
            or (target.round_number is not None and target.round_number != room.round_number)
        ):
            raise MembershipChangedError("房间或局次已经变化，请刷新当前房间后重试")
        self.rooms.ensure_not_expired(room)

    async def _load_save(
        self, sid: str, game_key: str, options: dict[str, Any], actor: str,
    ) -> dict[str, Any] | None:
        if game_key != "deepwild" or "saveId" not in options:
            return None
        data = await self.engines[game_key].load_save(options["saveId"], actor)
        await self._revalidate(sid)
        return data

    async def _save_before_commit(self, sid: str, room: ArcadeRoom) -> None:
        if room.game_key == "deepwild" and room.phase == "playing":
            await self.engines[room.game_key].checkpoint_async(room, required=True)
            await self._revalidate(sid)
            self.rooms.ensure_not_expired(room)

    async def _revalidate(self, sid: str) -> None:
        if sid in self.event_locks and not await self._session_is_current(sid):
            raise StaleSessionError

    @asynccontextmanager
    async def _room_lock(self, sid: str, room: ArcadeRoom) -> AsyncIterator[None]:
        queued = room.lock.locked()
        async with room.lock:
            if queued:
                await self._revalidate(sid)
            yield

    @asynccontextmanager
    async def _locked_player(
        self, sid: str, raw_data: Any,
    ) -> AsyncIterator[tuple[ArcadeRoom, ArcadePlayer]]:
        target = MembershipTarget.model_validate(raw_data or {})
        room, player = await self._context(sid)
        async with self._room_lock(sid, room):
            self._check_membership_target(target, room, player_id=player.id)
            if player.left_room or sid not in self.active_sids.get((room.code, player.id), ()):
                raise MembershipChangedError("当前连接已离开房间，请重新进入")
            yield room, player

    async def _exit_context(
        self, sid: str, target: MembershipTarget
    ) -> tuple[ArcadeRoom, ArcadePlayer] | None:
        session = await self._server.get_session(sid)
        account_id = session.get("account_id")
        if not isinstance(account_id, str) or not account_id:
            raise ArcadeRoomError("登录状态无效，请重新登录")
        active = self.rooms.active_room_for_account(account_id)
        if active is not None:
            room, player = active
            self._check_membership_target(target, room, player_id=player.id)
        return active

    def _entry_response(
        self, room: ArcadeRoom, player_id: str, token: str | None = None
    ) -> dict[str, Any]:
        player = room.player(player_id)
        response = {
            **self._membership_response(player.account_id),
            "activeRoom": True,
            "roomCode": room.code,
            "gameKey": room.game_key,
            "playerId": player.id,
            "snapshot": build_room_view(
                room, player, self.engines[room.game_key],
                self._room_spectators(room.code),
            ),
        }
        if token is not None:
            response["resumeToken"] = token
        return response

    @asynccontextmanager
    async def _switching_seat(
        self, sid: str, account_id: str, target: RoomSwitch | None,
    ) -> AsyncIterator[ArcadePlayer | None]:
        watched = self._spectator_for_account(account_id)
        if target is None:
            if watched:
                raise MembershipChangedError("观战状态已变化，请重新选择房间")
            yield None
            return

        active = self.rooms.active_room_for_account(account_id)
        if watched:
            room = self.rooms.get_room(watched[0])
            player = None
        elif active:
            room, player = active
        else:
            raise MembershipChangedError("原房间已经退出，请重新操作")

        async with self._room_lock(sid, room):
            self._check_membership_target(
                target, room, player_id=player.id if player else None,
                spectator_id=watched[1].id if watched else None,
            )
            version = self._membership_response(account_id)["membershipVersion"]
            if (
                (player is not None and self.rooms.is_active(room)) != target.abandon
                or version != target.membership_version
            ):
                raise MembershipChangedError("原房间或局次已经变化，请重新确认换房")
            if target.abandon and room.game_key == "deepwild":
                await self._save_before_commit(sid, room)
                if version != self._membership_response(account_id)["membershipVersion"]:
                    raise MembershipChangedError("原房间已经变化，请重新确认换房")
            # Validate and commit the new membership without yielding the event loop.
            yield player
            if target.abandon and room.phase == "finished":
                try:
                    await self._persist_match(room)
                except Exception:
                    self.logger.exception("Failed to record the previous match after switching")
        if player is not None:
            await self._notify(self._notify_exit(room, player, switching_sid=sid))
        elif watched:
            room.revision += 1
            await self._eject_spectator(room.code, account_id, "已退出观战", skip_notification_sid=sid)
            await self._notify(self.broadcast_room(room))

    async def _complete_entry(
        self,
        sid: str,
        room: ArcadeRoom,
        member: ArcadePlayer | ArcadeSpectator,
        token: str | None = None,
    ) -> dict[str, Any]:
        """Attach the committed seat. Notifications do not determine the outcome."""
        account_id = member.account_id
        try:
            async with self._room_lock(sid, room):
                # The destination host may have closed the room or removed the
                # seat while notifications were sent to the old room.
                self._ensure_current_seat(room, member)
                self.rooms.ensure_not_expired(room)
                if isinstance(member, ArcadeSpectator):
                    await self._bind_watch_session(sid, room, member)
                else:
                    await self._bind_session(sid, room, member.id)
                    if self.rooms.is_active(room):
                        self.schedule_bot_turns(room)
                        self.schedule_realtime_game(room)
            await self._notify(self.broadcast_room(room))
            await self._notify(self.broadcast_lobby())
            self._ensure_current_seat(room, member)
            if isinstance(member, ArcadePlayer):
                return self._entry_response(room, member.id, token)
            target = room.player(member.target_player_id)
            return {
                **self._membership_response(account_id),
                "roomCode": room.code,
                "gameKey": room.game_key,
                "spectatorId": member.id,
                "targetPlayerId": target.id,
                "snapshot": build_spectator_room_view(
                    room, target, member, self.engines[room.game_key],
                    self._room_spectators(room.code),
                ),
            }
        except (ArcadeRoomError, StaleSessionError):
            raise
        except Exception:
            self.logger.exception("Failed to attach to committed room")
            if isinstance(member, ArcadePlayer) and not self.active_sids.get((room.code, member.id)):
                member.connected = False
                room.revision += 1
                self.rooms.update_presence(room)
            await self._notify(self.broadcast_room(room))
            await self._notify(self.broadcast_lobby())
            return {
                **self._membership_response(account_id),
                "ok": False, "errorCode": "ENTRY_COMMITTED",
                "error": "房间已切换，请重新进入房间",
            }

    def _ensure_current_seat(
        self, room: ArcadeRoom, member: ArcadePlayer | ArcadeSpectator,
    ) -> None:
        if isinstance(member, ArcadeSpectator):
            current = self.spectators.get((room.code, member.account_id))
        else:
            seat = self.rooms.active_room_for_account(member.account_id)
            current = seat[1] if seat else None
        if self.rooms.rooms.get(room.code) is not room or current is not member:
            raise MembershipChangedError("座位已经变化，请重新进入房间")

    async def create_room(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = CreatePayload.model_validate(raw_data or {})
            self.rooms.engine(payload.game_key)
            identity = await self._identity(sid)
            request_key = (identity["id"], payload.request_id) if payload.request_id else None
            previous = self.created_requests.get(request_key) if request_key else None
            if previous is not None:
                active = self.rooms.active_room_for_account(identity["id"])
                if active is None or (active[0].code, active[1].id) != previous[:2]:
                    raise MembershipChangedError("这次创建的房间已经退出，请重新操作")
                room, player = active
                return await self._complete_entry(sid, room, player, previous[2])
            loaded = await self._load_save(sid, payload.game_key, payload.options, identity["id"])
            async with self._switching_seat(
                sid, identity["id"], payload.switch_from
            ) as previous_seat:
                room, player, token = self.rooms.create_room(
                    payload.game_key,
                    identity["player_name"],
                    identity["id"],
                    payload.options,
                    identity["avatar_url"],
                    is_guest=identity["is_guest"],
                    room_name=payload.room_name,
                    loaded_save=loaded,
                    switch_from=previous_seat,
                )
                if request_key is not None:
                    self.created_requests[request_key] = (room.code, player.id, token)
                    if len(self.created_requests) > 1024:
                        self.created_requests.popitem(last=False)
            return await self._complete_entry(sid, room, player, token)
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def join_room(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = JoinPayload.model_validate(raw_data or {})
            identity = await self._identity(sid)
            active = self.rooms.active_room_for_account(identity["id"])
            if active is not None and active[0].code == payload.room_code.strip().upper():
                room, player = active
                if room.game_key != payload.game_key:
                    raise ArcadeRoomError("房间所属游戏不正确")
                return await self._complete_entry(sid, room, player)
            async with self._switching_seat(
                sid, identity["id"], payload.switch_from
            ) as previous_seat:
                room, player, token = self.rooms.join_room(
                    payload.room_code,
                    payload.game_key,
                    identity["player_name"],
                    identity["id"],
                    identity["avatar_url"],
                    is_guest=identity["is_guest"],
                    ready=False,
                    switch_from=previous_seat,
                )
            return await self._complete_entry(sid, room, player, token)
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def resume_room(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = ResumePayload.model_validate(raw_data or {})
            identity = await self._identity(sid)
            self._ensure_not_spectating(identity["id"])
            room = self.rooms.get_room(payload.room_code)
            async with self._room_lock(sid, room):
                room, player = self.rooms.resume(
                    payload.room_code, payload.token, identity["id"]
                )
                player.name = identity["player_name"]
                player.avatar_url = identity["avatar_url"]
                player.is_guest = identity["is_guest"]
            return await self._complete_entry(sid, room, player)
        except (ValidationError, ArcadeRoomError, KeyError) as error:
            return error_response(error)

    async def inspect_watch_room(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = WatchInspectPayload.model_validate(raw_data or {})
            identity = await self._identity(sid)
            room = self._watchable_room(payload, identity)
            return {
                "ok": True,
                "room": build_lobby_room_view(
                    room,
                    self.engines[room.game_key],
                    spectator_count=len(self._room_spectators(room.code)),
                ),
            }
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def watch_room(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = WatchPayload.model_validate(raw_data or {})
            identity = await self._identity(sid)
            room = self._watchable_room(payload, identity)
            target = room.player(payload.target_id)
            if target.left_room:
                raise ArcadeRoomError("这名玩家已经离开对局")
            lock_key = (room.code, room.operation_id, identity["id"])
            locked_target_id = self.watch_target_locks.get(lock_key)
            if locked_target_id is not None and locked_target_id != target.id:
                locked_target = room.player(locked_target_id)
                raise ArcadeRoomError(
                    f"本局已固定观看{locked_target.name}，不能切换视角"
                )
            existing = self.spectators.get((room.code, identity["id"]))
            if existing is not None and existing.target_player_id != target.id:
                raise ArcadeRoomError("请先退出当前观战")
            is_new = existing is None
            spectator = existing or ArcadeSpectator(
                id=secrets.token_urlsafe(10),
                account_id=identity["id"],
                name=identity["player_name"],
                avatar_url=identity["avatar_url"],
                is_guest=identity["is_guest"],
                target_player_id=target.id,
            )
            if is_new:
                async with self._switching_seat(
                    sid, identity["id"], payload.switch_from
                ) as previous_seat:
                    # Recheck the destination if we had to wait on the source lock.
                    if (
                        self._watchable_room(payload, identity) is not room
                        or room.operation_id != lock_key[1] or target.left_room
                    ):
                        raise MembershipChangedError("观战房间已变化，请重新选择")
                    self.rooms.release_for_switch(identity["id"], previous_seat)
                    self.watch_target_locks[lock_key] = target.id
                    self.spectators[(room.code, spectator.account_id)] = spectator
                    self.watched_rooms[spectator.account_id] = room.code
                    room.revision += 1
            return await self._complete_entry(sid, room, spectator)
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def unwatch_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            target = MembershipTarget.model_validate(raw_data or {})
            identity = await self._identity(sid)
            watched = self._spectator_for_account(identity["id"])
            if watched is None:
                return {"ok": True}
            room = self.rooms.get_room(watched[0])
            self._check_membership_target(target, room, spectator_id=watched[1].id)
            room.revision += 1
            await self._eject_spectator(room.code, identity["id"], "你已退出观战")
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def detach_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            if await self._is_spectator_session(sid):
                room, spectator = await self._watch_context(sid)
                target = MembershipTarget.model_validate(raw_data or {})
                self._check_membership_target(target, room, spectator_id=spectator.id)
                await self._disconnect_spectator(sid, await self._server.get_session(sid))
                await self._notify(self._server.leave_room(
                    sid, self._spectator_channel(room.code, spectator.account_id)
                ))
                await self._clear_room_session(sid, room.code, spectator.id)
                return {"ok": True}
            async with self._locked_player(sid, raw_data) as (room, player):
                key = (room.code, player.id)
                self.active_sids[key].discard(sid)
                if not self.active_sids[key]:
                    self.active_sids.pop(key, None)
                player.connected = bool(self.active_sids.get(key))
                room.revision += 1
                self.rooms.update_presence(room)
                if room.game_key == "deepwild" and not player.connected:
                    await self.engines["deepwild"].checkpoint_async(room)
            await self._notify(self._server.leave_room(sid, self._channel(room.code, player.id)))
            await self._clear_room_session(sid, room.code, player.id)
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            return {"ok": True, "seatPreserved": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def leave_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        return await self._exit_room(sid, raw_data, abandon=False)

    async def abandon_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        return await self._exit_room(sid, raw_data, abandon=True)

    async def _exit_room(
        self, sid: str, raw_data: Any, *, abandon: bool
    ) -> dict[str, Any]:
        """Release the account seat and every attached tab as one lifecycle."""
        if await self._is_spectator_session(sid):
            return await self.unwatch_room(sid, raw_data)
        try:
            target = MembershipTarget.model_validate(raw_data or {})
            active = await self._exit_context(sid, target)
            if active is None:
                await self._clear_room_session(sid)
                return {"ok": True, "seatPreserved": False}
            room, player = active
            async with self._room_lock(sid, room):
                self._check_membership_target(target, room, player_id=player.id)
                if abandon:
                    await self._save_before_commit(sid, room)
                    self.rooms.abandon(room, player.id)
                    if room.phase == "finished":
                        await self._persist_match(room)
                else:
                    if self.rooms.is_active(room):
                        raise MembershipChangedError(
                            "对局已经开始，请确认认输或放弃后再退出"
                        )
                    self.rooms.leave(room, player.id)
            await self._notify_exit(room, player)
            await self.broadcast_lobby()
            return {"ok": True, "seatPreserved": False}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def _notify_exit(
        self, room: ArcadeRoom, player: ArcadePlayer, *, switching_sid: str | None = None,
    ) -> None:
        await self._eject_player(
            room.code, player.id, account_id=player.account_id,
            event="arcade:left", message="你已退出房间", silent=True,
            skip_notification_sid=switching_sid,
        )
        if self.rooms.rooms.get(room.code) is room:
            await self.broadcast_room(room)
        else:
            await self._close_room(room, "房间已经关闭，观战已经结束")

    async def set_ready(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = ReadyPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                self.rooms.set_ready(room, player.id, payload.ready)
            await self.broadcast_room(room)
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def start_game(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            async with self._locked_player(sid, raw_data) as (room, player):
                loaded = None
                if player.id == room.host_id and room.phase == "lobby":
                    loaded = await self._load_save(sid, room.game_key, room.options, player.account_id)
                self.rooms.start(room, player.id, loaded_save=loaded)
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            self.schedule_bot_turns(room)
            self.schedule_realtime_game(room)
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def game_action(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = ActionPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                if (room.game_key == "deepwild" and payload.action == "save"
                        and not payload.payload and not room.pending_request and not room.state.actions):
                    await self._save_before_commit(sid, room)
                self.rooms.act(room, player.id, payload.action, payload.payload)
                if room.phase == "finished":
                    await self._persist_match(room)
            await self.broadcast_room(room)
            self.schedule_bot_turns(room)
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def realtime_input(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = RealtimeInputPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                engine = self.engines[room.game_key]
                input_handler = getattr(engine, "apply_input", None)
                if not callable(input_handler):
                    raise ArcadeRoomError("这个游戏不接收实时移动输入")
                self._check_realtime_input_rate(room.code, player.id)
                accepted = bool(
                    input_handler(
                        room,
                        player,
                        payload.sequence,
                        payload.input_mask,
                    )
                )
            return {
                "ok": True,
                "accepted": accepted,
                "sequence": payload.sequence,
            }
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def spectator_frame(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = SpectatorFramePayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                registration = game_registration(room.game_key)
                if not (
                    registration
                    and registration.capabilities.spectator_frames
                ):
                    raise ArcadeRoomError("这个游戏不接收观战画面同步")
                if room.phase != "playing":
                    raise ArcadeRoomError("当前对局不接收观战画面同步")
                if len(
                    json.dumps(
                        payload.state,
                        ensure_ascii=False,
                        separators=(",", ":"),
                    ).encode("utf-8")
                ) > MAX_SPECTATOR_FRAME_BYTES:
                    raise ArcadeRoomError("观战画面数据过大")
                self._check_spectator_frame_rate(room.code, player.id)
                frame = {
                    "roomCode": room.code,
                    "gameKey": room.game_key,
                    "gameId": room.operation_id,
                    "roundNumber": room.round_number,
                    "targetPlayerId": player.id,
                    "sequence": payload.sequence,
                    "state": payload.state,
                }
            for spectator in self._room_spectators(room.code):
                if spectator.target_player_id != player.id:
                    continue
                await self._server.emit(
                    "arcade:spectator:frame",
                    frame,
                    room=self._spectator_channel(
                        room.code, spectator.account_id
                    ),
                )
            return {"ok": True, "sequence": payload.sequence}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def restart_game(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            async with self._locked_player(sid, raw_data) as (room, player):
                self.rooms.restart(room, player.id)
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            self.schedule_bot_turns(room)
            self.schedule_realtime_game(room)
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def kick_player(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = TargetPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                target = room.player(payload.target_id)
                self.rooms.kick(room, player.id, target.id)
            await self._eject_player(
                room.code,
                target.id,
                account_id=target.account_id,
                event="arcade:kicked",
                message="你已被房主移出房间",
            )
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def dissolve_room(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        try:
            async with self._locked_player(sid, raw_data) as (room, player):
                players = [
                    (member.id, member.account_id) for member in room.players
                ]
                self.rooms.dissolve(room, player.id)
            for player_id, account_id in players:
                await self._eject_player(
                    room.code,
                    player_id,
                    account_id=account_id,
                    event="arcade:closed",
                    message="房主已解散房间",
                    silent=player_id == player.id,
                )
            await self._close_room(room, "房主已解散房间，观战已经结束")
            await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def send_chat(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = ChatPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                self.rooms.send_chat(room, player.id, payload.content)
            await self.broadcast_room(room)
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def request_game_action(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = GameRequestPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                returned_to_lobby = self.rooms.request_game_action(
                    room, player.id, payload.kind
                )
            await self.broadcast_room(room)
            if room.phase == "scoring":
                self.schedule_bot_turns(room)
            if returned_to_lobby:
                await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def resolve_game_request(
        self, sid: str, raw_data: Any
    ) -> dict[str, Any]:
        try:
            payload = ResolveRequestPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                request = room.pending_request
                if (request and request.kind == "end_table" and payload.accept
                        and request.requester_id != player.id):
                    await self._save_before_commit(sid, room)
                returned_to_lobby = self.rooms.resolve_game_request(
                    room,
                    player.id,
                    payload.accept,
                )
                if room.phase == "finished":
                    await self._persist_match(room)
            await self.broadcast_room(room)
            if room.phase == "scoring":
                self.schedule_bot_turns(room)
            if returned_to_lobby:
                await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def update_rules(self, sid: str, raw_data: Any) -> dict[str, Any]:
        try:
            payload = RulesPayload.model_validate(raw_data or {})
            async with self._locked_player(sid, raw_data) as (room, player):
                self.rooms.update_options(room, player.id, payload.options)
            await self.broadcast_room(room)
            await self.broadcast_lobby()
            return {"ok": True}
        except (ValidationError, *ACTION_ERRORS) as error:
            return error_response(error)

    async def list_rooms(
        self, sid: str, raw_data: Any = None
    ) -> dict[str, Any]:
        return {"ok": True, "rooms": self.lobby_view()}

    async def _close_room(self, room: ArcadeRoom, message: str) -> None:
        """Release runtime resources after the manager has released the seats."""
        if room.code in self.rooms.rooms:
            return
        self.bot_rerun_requested.discard(room.code)
        for tasks in (self.bot_tasks, self.realtime_tasks):
            task = tasks.pop(room.code, None)
            if task is not None:
                task.cancel()
        for limits in (self.realtime_input_times, self.spectator_frame_times):
            for key in tuple(limits):
                if key[0] == room.code:
                    limits.pop(key, None)
        await self._eject_room_spectators(room.code, message)

    async def maintain(self) -> None:
        # Retry failed offline checkpoints before normal disconnect processing.
        for room in list(self.rooms.rooms.values()):
            if (room.game_key == "deepwild" and room.phase == "playing"
                    and not room.lock.locked() and any(not p.connected for p in room.human_players)):
                async with room.lock:
                    await self.engines["deepwild"].checkpoint_async(room)
        changed_rooms = self.rooms.maintain()
        for room in changed_rooms:
            await self._notify(self._publish_maintenance(room))
        if changed_rooms:
            await self.broadcast_lobby()

    async def _publish_maintenance(self, room: ArcadeRoom) -> None:
        if self.rooms.rooms.get(room.code) is not room:
            await self._close_room(room, "房间已到期，观战已经结束")
            return
        if room.phase == "finished":
            await self._persist_match(room)
        await self.broadcast_room(room)

    def _can_run(self, room: ArcadeRoom) -> bool:
        return (
            not self.closing
            and self.release.running
            and self.rooms.rooms.get(room.code) is room
            and room.has_online_humans
        )

    def schedule_bot_turns(self, room: ArcadeRoom) -> None:
        """Ensure at most one background AI driver is active per room."""
        if not self._can_run(room) or not self.rooms.bots.supports(self.engines[room.game_key]):
            return
        current = self.bot_tasks.get(room.code)
        if current is not None and not current.done():
            self.bot_rerun_requested.add(room.code)
            return
        task = asyncio.create_task(
            self._run_bot_turns(room),
            name=f"arcade-bot-{room.code}",
        )
        self.bot_tasks[room.code] = task
        task.add_done_callback(
            lambda completed, room_code=room.code: self._bot_task_done(
                room_code, completed
            )
        )

    async def resume_bot_turns(self) -> None:
        for room in self.rooms.rooms.values():
            self.schedule_bot_turns(room)

    async def resume_realtime_games(self) -> None:
        for room in self.rooms.rooms.values():
            self.schedule_realtime_game(room)

    async def warm_up(self) -> None:
        """Warm optional external engines without blocking application startup."""
        for game_key, engine in self.engines.items():
            warmer = getattr(engine, "warm_up", None)
            if not callable(warmer):
                continue
            try:
                result = warmer()
                if inspect.isawaitable(result):
                    await result
            except Exception:
                self.logger.warning(
                    "Game engine warm-up failed; lazy startup remains available",
                    exc_info=True,
                    extra={
                        "event": "engine.warmup_failed",
                        "game_key": game_key,
                    },
                )

    async def close(self) -> None:
        self.closing = True
        self.bot_rerun_requested.clear()
        tasks = [*self.bot_tasks.values(), *self.realtime_tasks.values()]
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self.bot_tasks.clear()
        self.realtime_tasks.clear()
        self.realtime_input_times.clear()
        for engine in self.engines.values():
            closer = getattr(engine, "close", None)
            if callable(closer):
                result = closer()
                if inspect.isawaitable(result):
                    await result

    async def _run_bot_turns(self, room: ArcadeRoom) -> None:
        engine = self.engines[room.game_key]
        loop = asyncio.get_running_loop()
        action_interval = self.rooms.bots.action_interval_seconds(engine)
        next_action_at = loop.time() + action_interval
        for _ in range(self.rooms.bots.max_automatic_actions):
            async with room.lock:
                if not self._can_run(room):
                    return
                revision = room.revision
                snapshot = copy.deepcopy(room)

            selected = await self.rooms.bots.select_action(snapshot, engine)
            if selected is None:
                return

            delay = next_action_at - loop.time()
            if delay > 0:
                await asyncio.sleep(delay)

            async with room.lock:
                if not self._can_run(room):
                    return
                if room.revision != revision:
                    next_action_at = loop.time() + action_interval
                    continue
                self.rooms.apply_bot_action(room, selected)
                if room.phase == "finished":
                    await self._persist_match(room)
                next_action_at = loop.time() + action_interval
            await self.broadcast_room(room)
            if room.phase == "finished":
                await self.broadcast_lobby()
        raise RuntimeError("AI 自动行动超过安全上限")

    def _bot_task_done(
        self,
        room_code: str,
        task: asyncio.Task[None],
    ) -> None:
        if self.bot_tasks.get(room_code) is task:
            self.bot_tasks.pop(room_code, None)
        if task.cancelled():
            return
        error = task.exception()
        if error is not None:
            self.logger.error(
                "AI room driver failed",
                exc_info=(type(error), error, error.__traceback__),
                extra={"event": "bot.driver_failed", "room_code": room_code},
            )
        if (
            not self.closing
            and room_code in self.bot_rerun_requested
            and (room := self.rooms.rooms.get(room_code)) is not None
        ):
            self.bot_rerun_requested.discard(room_code)
            self.schedule_bot_turns(room)

    def schedule_realtime_game(self, room: ArcadeRoom) -> None:
        if not self._can_run(room) or room.phase != "playing":
            return
        engine = self.engines[room.game_key]
        if not callable(getattr(engine, "tick", None)):
            return
        current = self.realtime_tasks.get(room.code)
        if current is not None and not current.done():
            return
        task = asyncio.create_task(
            self._run_realtime_game(room),
            name=f"arcade-realtime-{room.code}",
        )
        self.realtime_tasks[room.code] = task
        task.add_done_callback(
            lambda completed, room_code=room.code: self._realtime_task_done(
                room_code,
                completed,
            )
        )

    async def _run_realtime_game(self, room: ArcadeRoom) -> None:
        engine = self.engines[room.game_key]
        tick_handler = getattr(engine, "tick")
        tick_rate = int(getattr(engine, "realtime_tick_rate", 30))
        snapshot_rate = int(getattr(engine, "realtime_snapshot_rate", 15))
        if not 1 <= tick_rate <= 60 or not 1 <= snapshot_rate <= tick_rate:
            raise RuntimeError("实时游戏 tick 或快照频率不正确")
        frame_interval = max(1, round(tick_rate / snapshot_rate))
        tick_interval = 1 / tick_rate
        loop = asyncio.get_running_loop()
        deadline = loop.time()
        ticks_since_frame = 0

        while not self.closing:
            deadline += tick_interval
            await asyncio.sleep(max(0, deadline - loop.time()))
            if loop.time() - deadline > tick_interval * 4:
                deadline = loop.time()

            should_send_frame = False
            should_send_snapshot = False
            finished = False
            changed = False
            async with room.lock:
                if not self._can_run(room):
                    return
                if room.phase != "playing":
                    return
                state = room.state
                previous_boundary = (
                    getattr(state, "stage", None),
                    getattr(state, "round_number", None),
                )
                # A game may drive a separate simulation process. Keep the
                # room lock while awaiting it, without blocking other rooms.
                result = tick_handler(room)
                changed = bool(await result if inspect.isawaitable(result) else result)
                current_boundary = (
                    getattr(room.state, "stage", None),
                    getattr(room.state, "round_number", None),
                )
                if changed:
                    room.revision += 1
                    ticks_since_frame += 1
                    should_send_frame = ticks_since_frame >= frame_interval
                    if should_send_frame:
                        ticks_since_frame = 0
                should_send_snapshot = previous_boundary != current_boundary
                finished = room.phase == "finished"
                if finished:
                    await self._persist_match(room)

            if should_send_frame or finished:
                await self.broadcast_realtime_frame(room)
            if should_send_snapshot or finished:
                await self.broadcast_room(room)
            if finished:
                await self.broadcast_lobby()
                return

    def _realtime_task_done(
        self,
        room_code: str,
        task: asyncio.Task[None],
    ) -> None:
        owned_task = self.realtime_tasks.get(room_code) is task
        if owned_task:
            self.realtime_tasks.pop(room_code, None)
            for key in tuple(self.realtime_input_times):
                if key[0] == room_code:
                    self.realtime_input_times.pop(key, None)
        if task.cancelled():
            return
        error = task.exception()
        if error is not None:
            self.logger.error(
                "Realtime room driver failed",
                exc_info=(type(error), error, error.__traceback__),
                extra={
                    "event": "realtime.driver_failed",
                    "room_code": room_code,
                },
            )
            return
        # A rematch can enter ``playing`` while the previous room driver is
        # returning but before its done callback runs. Start the replacement
        # here so an immediate restart never loses the simulation clock.
        room = self.rooms.rooms.get(room_code)
        if owned_task and not self.closing and room is not None:
            self.schedule_realtime_game(room)

    def _check_realtime_input_rate(
        self,
        room_code: str,
        player_id: str,
    ) -> None:
        now = asyncio.get_running_loop().time()
        timestamps = self.realtime_input_times[(room_code, player_id)]
        while timestamps and now - timestamps[0] >= 1:
            timestamps.popleft()
        if len(timestamps) >= 90:
            raise ArcadeRoomError("操作过于频繁，请稍后再试")
        timestamps.append(now)

    def _check_spectator_frame_rate(
        self,
        room_code: str,
        player_id: str,
    ) -> None:
        now = asyncio.get_running_loop().time()
        timestamps = self.spectator_frame_times[(room_code, player_id)]
        while timestamps and now - timestamps[0] >= 1:
            timestamps.popleft()
        if len(timestamps) >= MAX_SPECTATOR_FRAMES_PER_SECOND:
            raise ArcadeRoomError("观战画面同步过于频繁")
        timestamps.append(now)

    def lobby_view(self) -> list[dict[str, Any]]:
        spectator_counts = Counter(self.watched_rooms.values())
        return build_lobby_view(
            list(self.rooms.rooms.values()),
            self.engines,
            spectator_counts,
        )

    async def broadcast_lobby(self) -> None:
        await self._broadcast_memberships()
        await self._server.emit("arcade:lobby", self.lobby_view())

    async def broadcast_room(self, room: ArcadeRoom) -> None:
        await self._broadcast_memberships({
            player.account_id for player in room.players if not player.is_bot
        } | {spectator.account_id for spectator in self._room_spectators(room.code)})
        if (
            room.phase == "lobby"
            or not room.options.get("allowSpectators", True)
        ):
            await self._eject_room_spectators(
                room.code,
                "房间已回到等待阶段，观战已经结束",
            )
        else:
            active_player_ids = {
                player.id for player in room.players if not player.left_room
            }
            for spectator in list(self._room_spectators(room.code)):
                if spectator.target_player_id not in active_player_ids:
                    await self._eject_spectator(
                        room.code,
                        spectator.account_id,
                        "被观战玩家已经离开，对局观战结束",
                    )
        spectators = self._room_spectators(room.code)
        for member in [*room.players, *spectators]:
            if isinstance(member, ArcadePlayer) and member.left_room:
                continue
            await self._notify(self._publish_snapshot(room, member, spectators))

    async def _publish_snapshot(
        self, room: ArcadeRoom, member: ArcadePlayer | ArcadeSpectator,
        spectators: list[ArcadeSpectator],
    ) -> None:
        engine = self.engines[room.game_key]
        if isinstance(member, ArcadeSpectator):
            channel = self._spectator_channel(room.code, member.account_id)
            snapshot = build_spectator_room_view(
                room, room.player(member.target_player_id), member, engine, spectators,
            )
        else:
            channel = self._channel(room.code, member.id)
            snapshot = build_room_view(room, member, engine, spectators)
        await self._server.emit("arcade:snapshot", snapshot, room=channel)

    async def broadcast_realtime_frame(self, room: ArcadeRoom) -> None:
        engine = self.engines[room.game_key]
        frame_builder = getattr(engine, "realtime_frame", None)
        if not callable(frame_builder):
            return
        spectators = self._room_spectators(room.code)
        for player in room.players:
            if player.left_room:
                continue
            await self._server.emit(
                "arcade:frame",
                {**frame_builder(room, player), "gameId": room.operation_id},
                room=self._channel(room.code, player.id),
            )
        for spectator in spectators:
            target = room.player(spectator.target_player_id)
            await self._server.emit(
                "arcade:frame",
                {**frame_builder(room, target), "gameId": room.operation_id},
                room=self._spectator_channel(
                    room.code,
                    spectator.account_id,
                ),
            )

    async def _bind_session(
        self, sid: str, room: ArcadeRoom, player_id: str
    ) -> None:
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            session = {}
        session.update(
            {
                "arcade_room_code": room.code,
                "arcade_player_id": player_id,
                "arcade_role": "player",
            }
        )
        session.pop("arcade_spectator_id", None)
        session.pop("arcade_watch_target_id", None)
        await self._server.save_session(sid, session)
        await self._server.enter_room(sid, self._channel(room.code, player_id))
        self.active_sids[(room.code, player_id)].add(sid)
        room.player(player_id).connected = True
        self.rooms.update_presence(room)

    async def _bind_watch_session(
        self,
        sid: str,
        room: ArcadeRoom,
        spectator: ArcadeSpectator,
    ) -> None:
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            session = {}
        session.update(
            {
                "arcade_room_code": room.code,
                "arcade_role": "spectator",
                "arcade_spectator_id": spectator.id,
                "arcade_watch_target_id": spectator.target_player_id,
            }
        )
        session.pop("arcade_player_id", None)
        await self._server.save_session(sid, session)
        await self._server.enter_room(
            sid,
            self._spectator_channel(room.code, spectator.account_id),
        )
        self.spectator_sids[(room.code, spectator.account_id)].add(sid)

    async def _clear_room_session(
        self, sid: str, room_code: str | None = None, seat_id: str | None = None,
    ) -> None:
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            return
        if room_code is not None and (
            session.get("arcade_room_code") != room_code
            or (session.get("arcade_player_id") or session.get("arcade_spectator_id")) != seat_id
        ):
            return
        session.pop("arcade_room_code", None)
        session.pop("arcade_player_id", None)
        session.pop("arcade_role", None)
        session.pop("arcade_spectator_id", None)
        session.pop("arcade_watch_target_id", None)
        await self._server.save_session(sid, session)

    async def _eject_player(
        self,
        room_code: str,
        player_id: str,
        *,
        account_id: str,
        event: str,
        message: str,
        silent: bool = False,
        skip_notification_sid: str | None = None,
    ) -> None:
        key = (room_code, player_id)
        target_sids = list(self.active_sids.pop(key, set()))
        notification_sids = list(
            self.account_sids.get(account_id) or set(target_sids)
        )
        payload = {
            "roomCode": room_code,
            "playerId": player_id,
            "membershipVersion": self._membership_response(account_id)["membershipVersion"],
            "message": message,
            "silent": silent,
        }
        for target_sid in notification_sids:
            # A closure cancels pending entry on the initiating tab. It will
            # receive the new membership directly, but still needs unbinding.
            if target_sid == skip_notification_sid:
                continue
            await self._notify(self._server.emit(event, payload, to=target_sid))
        for target_sid in target_sids:
            await self._notify(self._server.leave_room(target_sid, self._channel(room_code, player_id)))
            await self._notify(self._clear_room_session(target_sid, room_code, player_id))

    def _remove_spectator(self, room_code: str, account_id: str) -> ArcadeSpectator | None:
        if self.watched_rooms.get(account_id) == room_code:
            self.watched_rooms.pop(account_id, None)
        return self.spectators.pop((room_code, account_id), None)

    async def _disconnect_spectator(
        self, sid: str, session: dict[str, Any]
    ) -> None:
        room_code = session.get("arcade_room_code")
        account_id = session.get("account_id")
        if not isinstance(room_code, str) or not isinstance(account_id, str):
            return
        key = (room_code, account_id)
        self.spectator_sids[key].discard(sid)
        if self.spectator_sids[key]:
            return
        self.spectator_sids.pop(key, None)
        removed = self._remove_spectator(room_code, account_id)
        room = self.rooms.rooms.get(room_code)
        if removed is not None and room is not None:
            room.revision += 1
            await self.broadcast_room(room)
            await self.broadcast_lobby()

    async def _eject_room_spectators(
        self, room_code: str, message: str
    ) -> None:
        for spectator in list(self._room_spectators(room_code)):
            await self._eject_spectator(
                room_code, spectator.account_id, message
            )
        self._clear_watch_target_locks(room_code)

    async def _eject_spectator(
        self,
        room_code: str,
        account_id: str,
        message: str,
        *, skip_notification_sid: str | None = None,
    ) -> None:
        key = (room_code, account_id)
        spectator = self._remove_spectator(room_code, account_id)
        target_sids = list(self.spectator_sids.pop(key, set()))
        if spectator is None and not target_sids:
            return
        payload = {
            "roomCode": room_code, "message": message,
            "spectatorId": spectator.id if spectator is not None else None,
            "membershipVersion": self._membership_response(account_id)["membershipVersion"],
        }
        for target_sid in tuple(self.account_sids.get(account_id) or target_sids):
            if target_sid != skip_notification_sid:
                await self._notify(self._server.emit("arcade:watch:ended", payload, to=target_sid))
        for target_sid in target_sids:
            await self._notify(self._server.leave_room(
                target_sid, self._spectator_channel(room_code, account_id)
            ))
            await self._notify(self._clear_room_session(target_sid, room_code, payload["spectatorId"]))

    def _watchable_room(
        self,
        payload: WatchInspectPayload,
        identity: dict[str, Any],
    ) -> ArcadeRoom:
        room = self.rooms.get_room(payload.room_code)
        if room.game_key != payload.game_key:
            raise ArcadeRoomError("房间所属游戏不正确")
        reason = watch_restriction(room, is_guest=identity["is_guest"])
        if reason:
            raise ArcadeRoomError(reason)
        if any(
            not player.is_bot and player.account_id == identity["id"]
            for player in room.players
        ):
            raise ArcadeRoomError("你已经是这局游戏的玩家")
        return room

    def _ensure_not_spectating(self, account_id: str) -> None:
        if self._spectator_for_account(account_id) is not None:
            raise ArcadeRoomError("请先退出当前观战")

    def _spectator_for_account(
        self, account_id: str
    ) -> tuple[str, ArcadeSpectator] | None:
        code = self.watched_rooms.get(account_id)
        if code is None:
            return None
        return code, self.spectators[(code, account_id)]

    def _room_spectators(self, room_code: str) -> list[ArcadeSpectator]:
        return [
            spectator
            for (spectator_room_code, _), spectator
            in self.spectators.items()
            if spectator_room_code == room_code
        ]

    def _clear_watch_target_locks(self, room_code: str) -> None:
        for key in tuple(self.watch_target_locks):
            if key[0] == room_code:
                self.watch_target_locks.pop(key, None)

    async def _is_spectator_session(self, sid: str) -> bool:
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            return False
        return session.get("arcade_role") == "spectator"

    async def _session_is_current(self, sid: str) -> bool:
        try:
            session = await self._server.get_session(sid)
        except KeyError:
            return False
        if bool(session.get("is_guest", False)):
            return sid in self.sid_accounts and self.sid_accounts[sid] == session.get("account_id")
        account_id = session.get("account_id")
        token_hash = session.get("account_session_hash")
        if not isinstance(account_id, str) or not isinstance(token_hash, str):
            return False
        active = await run_db(account_store().session_is_active, account_id, token_hash)
        return active and self.sid_accounts.get(sid) == account_id

    async def _reject_stale_session(self, sid: str) -> dict[str, Any]:
        account_id = self.sid_accounts.get(sid)
        self.logger.warning(
            "Stale account socket session rejected",
            extra={
                "account_id": account_id,
                "event": "account.stale_session_rejected",
            },
        )
        await self._server.emit(
            "account:replaced",
            {"message": "账号登录状态已失效，请重新登录"},
            to=sid,
        )
        await self._server.disconnect(sid)
        return {
            "ok": False,
            "error": "账号登录状态已失效，请重新登录",
            "sessionReplaced": True,
        }

    async def _context(self, sid: str):
        try:
            session = await self._server.get_session(sid)
            if session.get("arcade_role") == "spectator":
                raise KeyError("spectator")
            room = self.rooms.get_room(session["arcade_room_code"])
            player = room.player(session["arcade_player_id"])
            if player.account_id != session.get("account_id"):
                raise KeyError("account_id")
            return room, player
        except (KeyError, TypeError) as exc:
            raise ArcadeRoomError("连接还没有加入这个游戏房间") from exc

    async def _watch_context(
        self, sid: str
    ) -> tuple[ArcadeRoom, ArcadeSpectator]:
        try:
            session = await self._server.get_session(sid)
            if session.get("arcade_role") != "spectator":
                raise KeyError("player")
            room = self.rooms.get_room(session["arcade_room_code"])
            account_id = str(session["account_id"])
            spectator = self.spectators[(room.code, account_id)]
            if spectator.id != session.get("arcade_spectator_id"):
                raise KeyError("stale spectator")
            return room, spectator
        except (KeyError, TypeError) as exc:
            raise ArcadeRoomError("连接当前没有在观战") from exc

    async def _identity(self, sid: str) -> dict[str, Any]:
        try:
            session = await self._server.get_session(sid)
            identity_id = str(session["account_id"])
            player_name = session.get("player_name")
            avatar_url = session.get("avatar_url")
            is_guest = bool(session.get("is_guest", False))
            if isinstance(player_name, str) and player_name:
                return {
                    "id": identity_id,
                    "player_name": player_name,
                    "avatar_url": (
                        str(avatar_url) if avatar_url is not None else None
                    ),
                    "is_guest": is_guest,
                }
            account = await run_db(account_store().account_for_id, identity_id)
            await self._revalidate(sid)
            if account is None:
                raise KeyError(identity_id)
            return {
                "id": account.id,
                "player_name": account.player_name,
                "avatar_url": account.avatar_url,
                "is_guest": False,
            }
        except (KeyError, TypeError) as exc:
            raise ArcadeRoomError("登录状态无效，请重新登录") from exc

    async def _persist_match(self, room: ArcadeRoom) -> None:
        """Isolate the synchronous plugin contract from the live room."""
        if room.recorded:
            return
        if not room.stats_eligible:
            self._record_room(room)
            return
        snapshot = copy.deepcopy(room)
        await run_db(self._record_room, snapshot)
        if room.game_id == snapshot.game_id and snapshot.recorded:
            room.recorded = True

    def _record_room(self, room: ArcadeRoom) -> None:
        if (
            room.recorded
            or room.game_id is None
            or room.started_at is None
            or room.ended_at is None
            or room.winner is None
            or room.win_reason is None
        ):
            return
        if not room.stats_eligible:
            room.recorded = True
            has_guest = any(player.is_guest for player in room.players)
            self.logger.info(
                "Arcade match skipped because the round is unranked",
                extra={
                    "event": "match.skipped_guest" if has_guest else "match.skipped_casual",
                    "game_id": room.game_id,
                    "game_key": room.game_key,
                    "room_code": room.code,
                },
            )
            return
        engine = self.engines[room.game_key]
        match_persister = getattr(engine, "persist_match", None)
        if match_persister is not None:
            try:
                room.recorded = bool(match_persister(room, account_store()))
                if room.recorded:
                    self.logger.info(
                        "Arcade match persisted",
                        extra={
                            "event": "match.persisted",
                            "game_id": room.game_id,
                            "game_key": room.game_key,
                            "room_code": room.code,
                        },
                    )
            except Exception:
                self.logger.exception(
                    "Failed to persist %s match", room.game_key
                )
            return
        players = []
        score_reader = getattr(engine, "player_score", None)
        for player in room.players:
            role, alignment, won = engine.player_result(room, player)
            players.append(
                {
                    "accountId": player.account_id,
                    "playerName": player.name,
                    "seat": player.seat,
                    "role": role,
                    "alignment": alignment,
                    "won": won,
                    "isHost": player.id == room.host_id,
                    "isBot": player.is_bot,
                    "scoreValue": (
                        score_reader(room, player)
                        if score_reader is not None
                        else None
                    ),
                }
            )
        record_state = getattr(engine, "record_state", None)
        state = (
            record_state(room)
            if record_state is not None
            else asdict(room.state)
            if is_dataclass(room.state)
            else room.state
        )
        try:
            stored = account_store().record_game_match(
                game_key=room.game_key,
                game_name=engine.name,
                match_id=room.game_id,
                room_code=room.code,
                winner=room.winner,
                reason=room.win_reason,
                started_at=room.started_at,
                ended_at=room.ended_at,
                details={
                    "options": room.options,
                    "players": [
                        {
                            "id": player.id,
                            "name": player.name,
                            "seat": player.seat,
                            "role": players[index]["role"],
                            "alignment": players[index]["alignment"],
                            "isBot": player.is_bot,
                        }
                        for index, player in enumerate(room.players)
                    ],
                    "state": state,
                },
                players=[
                    result for result in players if not result["isBot"]
                ],
                participant_count=len(room.players),
                ranked=not any(player.is_bot for player in room.players),
            )
            room.recorded = stored
            if stored:
                self.logger.info(
                    "Arcade match persisted",
                    extra={
                        "event": "match.persisted",
                        "game_id": room.game_id,
                        "game_key": room.game_key,
                        "room_code": room.code,
                    },
                )
        except Exception:
            self.logger.exception("Failed to persist %s match", room.game_key)

    @property
    def _server(self) -> socketio.AsyncServer:
        if self.sio is None:
            raise RuntimeError("ArcadeRealtime has not been bound")
        return self.sio

    @staticmethod
    def _channel(room_code: str, player_id: str) -> str:
        return f"arcade-player:{room_code}:{player_id}"

    @staticmethod
    def _spectator_channel(room_code: str, account_id: str) -> str:
        return f"arcade-spectator:{room_code}:{account_id}"

arcade_realtime = ArcadeRealtime()
