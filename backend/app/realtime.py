from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any

import socketio

from .access import verify_access_token
from .accounts import account_store
from .arcade.models import ArcadePlayer, ArcadeRoom
from .arcade.realtime import arcade_realtime
from .db_async import run_db
from .games.avalon.models import Room as AvalonRoom
from .guests import guest_for_token
from .infrastructure import redis_url
from .room_state import RedisRoomStateStore


redis_connection_url = redis_url()
logger = logging.getLogger(__name__)
socketio_logger = logging.getLogger("game_hall.socketio")
engineio_logger = logging.getLogger("game_hall.engineio")
socket_manager = (
    socketio.AsyncRedisManager(redis_connection_url, channel="game-hall")
    if redis_connection_url is not None
    else None
)
sio = socketio.AsyncServer(
    async_mode="asgi",
    client_manager=socket_manager,
    logger=socketio_logger,
    engineio_logger=engineio_logger,
)
arcade_realtime.bind(sio)
room_state_store = RedisRoomStateStore(redis_connection_url)


def snapshot_rooms(state: dict[str, Any]) -> dict[str, ArcadeRoom]:
    """Reject a partial snapshot before touching runtime state or its timers."""
    legacy = {
        key: engine.restore_legacy_rooms
        for key, engine in arcade_realtime.engines.items()
        if callable(getattr(engine, "restore_legacy_rooms", None))
    }
    sections = set(state) - {"version"}
    if not sections or sections - {"arcade", *legacy}:
        raise ValueError("Missing or unknown room section")
    restored: dict[str, ArcadeRoom] = {}
    types: dict[str, type] = {}
    for section in sections:
        raw = state[section]
        if not isinstance(raw, dict):
            raise ValueError("Invalid room collection")
        rooms = raw if section == "arcade" else legacy[section](state)
        if rooms.keys() != raw.keys() or restored.keys() & rooms.keys():
            raise ValueError("Incomplete or duplicated legacy room")
        for code, room in rooms.items():
            if (not isinstance(code, str) or not code or not isinstance(room, ArcadeRoom)
                    or room.code != code or room.game_key not in arcade_realtime.engines):
                raise ValueError("Invalid room code, type or game")
            if (not room.players or any(not isinstance(p, ArcadePlayer) or not p.id for p in room.players)
                    or len({p.id for p in room.players}) != len(room.players)
                    or room.host_id not in {p.id for p in room.players}
                    or len({p.seat for p in room.players if not p.left_room})
                    != sum(not p.left_room for p in room.players)):
                raise ValueError("Invalid players in room")
            if room.game_key == "avalon":
                if not (isinstance(room.state, AvalonRoom)
                        or (room.state is None and room.phase == "lobby")):
                    raise ValueError("Invalid Avalon room state")
            else:
                if room.game_key not in types:
                    types[room.game_key] = type(arcade_realtime.engines[room.game_key].initial_state())
                if not isinstance(room.state, types[room.game_key]):
                    raise ValueError("Unexpected game state type")
            restored[code] = room
    return restored


def prepare_rooms(restored: dict[str, ArcadeRoom], restored_at: datetime) -> None:
    for room in restored.values():
        room.lock = asyncio.Lock()
        room.reset_lobby_consent()
        room.stats_eligible = getattr(room, "stats_eligible", True)
        room.host_offline_since = None
        engine = arcade_realtime.engines.get(room.game_key)
        repair_restored_room = getattr(engine, "repair_restored_room", None)
        if callable(repair_restored_room):
            repair_restored_room(room)

        had_connected_human = room.has_online_humans
        for player in room.players:
            player.is_bot = getattr(player, "is_bot", False)
            player.bot_difficulty = getattr(
                player,
                "bot_difficulty",
                "normal" if player.is_bot else None,
            )
            player.is_guest = getattr(player, "is_guest", False)
            player.left_room = getattr(player, "left_room", False)
            player.disconnected_at = None
            player.disconnect_timeout_handled = getattr(
                player, "disconnect_timeout_handled", False
            )
            player.disconnect_forfeited = getattr(
                player, "disconnect_forfeited", False
            )
            player.connected = player.is_bot
        if any(player.is_guest for player in room.players):
            room.stats_eligible = False
        if had_connected_human or room.all_humans_offline_since is None:
            room.all_humans_offline_since = restored_at


async def restore_room_state() -> None:
    state = await room_state_store.load()
    if state is None:
        return
    restored = snapshot_rooms(state)
    restored_at = datetime.now(timezone.utc)
    if room_state_store.seal:
        # A sealed generation already contains the exact disconnect times and
        # game checkpoints. Do not run legacy repairs or rewrite it on startup.
        control = arcade_realtime.release
        if control.store is not room_state_store:
            raise RuntimeError("A sealed hall requires release control")
        control.phase = "restoring"
        arcade_realtime.rooms.restore_rooms(restored, now=restored_at)
        return
    await run_db(prepare_rooms, restored, room_state_store.first_restore_at or restored_at)
    arcade_realtime.rooms.restore_rooms(restored, now=datetime.now(timezone.utc))
    room_state_store.ready = True
    # Persist the initial disconnect time before any game tasks can start.
    if restored:
        try:
            await persist_room_state()
        except BaseException:
            room_state_store.ready = False
            raise


async def persist_room_state() -> None:
    await room_state_store.save({"arcade": arcade_realtime.rooms.rooms})


async def close_room_state_store() -> None:
    await room_state_store.close()


async def resume_bot_turns() -> None:
    await arcade_realtime.resume_bot_turns()


async def resume_realtime_games() -> None:
    await arcade_realtime.resume_realtime_games()


async def warm_game_engines() -> None:
    await arcade_realtime.warm_up()


async def close_game_engines() -> None:
    await arcade_realtime.close()


async def maintain_game_rooms() -> None:
    while True:
        await asyncio.sleep(1)
        with arcade_realtime.release.operation(background=True) as accepted:
            if not accepted:
                continue
            try:
                await arcade_realtime.maintain()
            except Exception:
                logger.exception(
                    "Room maintenance iteration failed",
                    extra={"event": "maintenance.failed"},
                )
            try:
                await persist_room_state()
            except Exception:
                logger.exception("Room persistence failed", extra={"event": "room.save_failed"})


@sio.event
async def connect(sid: str, environ: dict, auth: Any) -> bool | None:
    with arcade_realtime.release.operation(background=True) as accepted:
        if not accepted:
            return False
        return await _connect(sid, auth)


async def _connect(sid: str, auth: Any) -> bool | None:
    token = auth.get("token") if isinstance(auth, dict) else None
    if not verify_access_token(token):
        logger.warning(
            "Socket connection rejected by access verification",
            extra={"event": "socket.connect_rejected"},
        )
        return False
    account_token = (
        auth.get("accountToken") if isinstance(auth, dict) else None
    )
    identity = await run_db(account_store().account_for_token, account_token)
    is_guest = False
    if identity is None:
        identity = guest_for_token(account_token)
        is_guest = identity is not None
    if identity is None:
        logger.warning(
            "Socket connection rejected by account verification",
            extra={"event": "socket.connect_rejected"},
        )
        return False
    fingerprint = None if is_guest else account_store().session_fingerprint(str(account_token))
    await sio.save_session(
        sid,
        {
            "account_id": identity.id,
            "account_session_hash": fingerprint,
            "player_name": identity.player_name,
            "avatar_url": identity.avatar_url,
            "is_guest": is_guest,
        },
    )
    # Login can replace the token while the initial lookup or session save waits.
    if fingerprint and not await run_db(account_store().session_is_active, identity.id, fingerprint):
        return False
    logger.debug(
        "Socket connected",
        extra={"account_id": identity.id, "event": "socket.connected"},
    )
    await arcade_realtime.on_connect(sid, identity.id)
    return None


@sio.event
async def disconnect(sid: str, reason: str) -> None:
    with arcade_realtime.release.operation(disconnect=True) as accepted:
        if accepted:
            await arcade_realtime.on_disconnect(sid)


async def replace_account_session_connections(account_id: str) -> int:
    return await arcade_realtime.replace_account_session(account_id)
