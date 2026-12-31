from __future__ import annotations

import copy
import hashlib
import logging
import random
import secrets
import string
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.app.games.base import GameEngine, GameRuleError
from .admission import join_restriction
from .bots import ArcadeBotService, BotAction
from .models import (
    ArcadeChatMessage,
    ArcadeGameRequest,
    ArcadeGameRequestKind,
    ArcadePlayer,
    ArcadeRoom,
    ArcadeUndoEntry,
    undo_entry_state,
    utc_now_iso,
)


logger = logging.getLogger(__name__)


ROOM_ALPHABET = "".join(
    character
    for character in string.ascii_uppercase + string.digits
    if character not in "0O1I"
)
LOBBY_RETENTION = timedelta(minutes=3)
FINISHED_RETENTION = timedelta(minutes=1)
MULTIPLAYER_RETENTION = timedelta(minutes=10)
SOLO_RETENTION = timedelta(minutes=30)
DISCONNECT_FORFEIT_GRACE = timedelta(minutes=10)
HOST_TRANSFER_GRACE = timedelta(seconds=20)
MAX_CHAT_LENGTH = 300
MAX_CHAT_MESSAGES = 100
MAX_ROOM_NAME_LENGTH = 20
FIRST_PLAYER_MODES = {"random", "host"}
MAX_UNDO_HISTORY = 100
ACTIVE_GAME_PHASES = {"setup", "playing", "bidding", "scoring"}


def game_is_active(room: ArcadeRoom, engine: GameEngine) -> bool:
    checker = getattr(engine, "is_active_phase", None)
    if checker is not None:
        return bool(checker(room.phase))
    return room.phase in ACTIVE_GAME_PHASES


def game_registration(game_key: str):
    """Resolve game metadata lazily to keep engines independent of rooms."""
    from backend.app.games.registry import game_registration as resolve

    return resolve(game_key)


def game_undo_actions(game_key: str) -> frozenset[str]:
    definition = game_registration(game_key)
    if definition is not None:
        return definition.capabilities.undo_actions
    return frozenset()


def game_supports_undo(game_key: str) -> bool:
    return bool(game_undo_actions(game_key))


def game_supports_draw(game_key: str) -> bool:
    definition = game_registration(game_key)
    return bool(definition and definition.capabilities.draw_requests)


def game_supports_score_request(game_key: str) -> bool:
    definition = game_registration(game_key)
    return bool(definition and definition.capabilities.score_requests)


def request_voter_ids(
    room: ArcadeRoom,
    engine: GameEngine,
    kind: str,
) -> set[str]:
    human_ids = {player.id for player in room.human_players}
    selector = getattr(engine, "request_voter_ids", None)
    if selector is None:
        return human_ids
    return human_ids & set(selector(room, kind))


def can_undo_for_player(room: ArcadeRoom, player_id: str) -> bool:
    if not room.undo_history:
        return False
    if not any(player.is_bot for player in room.players):
        return True
    return any(
        isinstance(entry, ArcadeUndoEntry)
        and entry.player_id == player_id
        for entry in room.undo_history
    )


class ArcadeRoomError(ValueError):
    pass


class ActiveRoomError(ArcadeRoomError):
    def __init__(self, room: ArcadeRoom) -> None:
        super().__init__(
            f"你已在{room.code}房间中，请先返回或退出当前对局"
        )
        self.room_code = room.code
        self.game_key = room.game_key


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class ArcadeRoomManager:
    def __init__(
        self,
        engines: dict[str, GameEngine],
        rng: random.Random | random.SystemRandom | None = None,
    ) -> None:
        self.engines = engines
        self.rooms: dict[str, ArcadeRoom] = {}
        self._seats: dict[str, tuple[ArcadeRoom, ArcadePlayer]] = {}
        self.rng = rng or random.SystemRandom()
        self.bots = ArcadeBotService()

    def create_room(
        self,
        game_key: str,
        player_name: str,
        account_id: str,
        options: dict[str, Any] | None = None,
        avatar_url: str | None = None,
        *,
        is_guest: bool = False,
        room_name: str | None = None,
        loaded_save: dict[str, Any] | None = None,
        switch_from: ArcadePlayer | None = None,
    ) -> tuple[ArcadeRoom, ArcadePlayer, str]:
        engine = self.engine(game_key)
        normalized_options = self._room_options(engine, options or {})
        if is_guest and normalized_options.get("allowGuests") is False:
            raise ArcadeRoomError("游客只能创建允许游客加入的休闲房间")
        name = self._normalize_name(player_name)
        normalized_room_name = self._normalize_room_name(room_name)
        if normalized_room_name is None:
            normalized_room_name = f"{name}的房间"
        code = self._new_code()
        token = secrets.token_urlsafe(32)
        player = ArcadePlayer(
            id=secrets.token_urlsafe(10),
            account_id=account_id,
            name=name,
            token_hash=hash_token(token),
            seat=0,
            avatar_url=avatar_url,
            is_guest=is_guest,
        )
        room = ArcadeRoom(
            code=code,
            game_key=game_key,
            host_id=player.id,
            players=[player],
            state=engine.initial_state(),
            name=normalized_room_name,
            options=normalized_options,
            listed=normalized_options.get(
                "listed", getattr(engine, "public_rooms", True)
            ),
            stats_eligible=not is_guest,
        )
        prepare = getattr(engine, "prepare_lobby", None)
        if callable(prepare):
            extra = {"loaded_save": loaded_save} if loaded_save is not None else {}
            prepare(room, options or {}, self.rooms.values(), **extra)
        self.release_for_switch(account_id, switch_from)
        self.rooms[code] = room
        self._seats[account_id] = (room, player)
        return room, player, token

    def join_room(
        self,
        code: str,
        game_key: str,
        player_name: str,
        account_id: str,
        avatar_url: str | None = None,
        *,
        is_guest: bool = False,
        # In-process engine integrations join prearranged games. Interactive
        # clients enter unready and must consent via set_ready.
        ready: bool = True,
        switch_from: ArcadePlayer | None = None,
    ) -> tuple[ArcadeRoom, ArcadePlayer, str]:
        room = self.get_room(code)
        engine = self.engine(room.game_key)
        if room.game_key != game_key:
            raise ArcadeRoomError("房间所属游戏不正确")
        reason = join_restriction(room, engine.max_players, is_guest=is_guest)
        if reason:
            raise ArcadeRoomError(reason)
        can_join = getattr(engine, "can_join_room", None)
        if callable(can_join) and not can_join(room, account_id):
            raise ArcadeRoomError("这个据点仅限原来的两位玩家加入")
        if any(
            not player.is_bot and player.account_id == account_id
            for player in room.players
        ):
            raise ArcadeRoomError("你的账号已经在这个房间中")
        name = self._normalize_name(player_name)
        if any(player.name.casefold() == name.casefold() for player in room.players):
            raise ArcadeRoomError("房间里已经有同名玩家")
        token = secrets.token_urlsafe(32)
        player = ArcadePlayer(
            id=secrets.token_urlsafe(10),
            account_id=account_id,
            name=name,
            token_hash=hash_token(token),
            seat=len(room.players),
            avatar_url=avatar_url,
            is_guest=is_guest,
            ready=ready,
        )
        self.release_for_switch(account_id, switch_from)
        room.players.append(player)
        self._seats[account_id] = (room, player)
        room.stats_eligible = not any(member.is_guest for member in room.players)
        room.revision += 1
        return room, player, token

    def resume(
        self,
        code: str,
        token: str,
        account_id: str,
    ) -> tuple[ArcadeRoom, ArcadePlayer]:
        room = self.get_room(code)
        self.ensure_not_expired(room)
        digest = hash_token(token)
        for player in room.players:
            if secrets.compare_digest(player.token_hash, digest):
                if player.account_id != account_id:
                    raise ArcadeRoomError("这个座位属于其他账号")
                seat = self.active_room_for_account(account_id)
                if player.left_room or seat is None or seat[1] is not player:
                    raise ArcadeRoomError("你已经退出这个房间")
                player.connected = True
                self.update_presence(room)
                room.revision += 1
                return room, player
        raise ArcadeRoomError("恢复凭证无效，请重新加入房间")

    def leave(self, room: ArcadeRoom, player_id: str) -> None:
        if self.is_active(room):
            raise ArcadeRoomError("对局进行中，请选择暂时返回或认输并退出")
        self._remove_player(room, player_id)
        if not room.human_players:
            self._drop_room(room)
            return
        if room.phase == "finished":
            self._prepare_lobby(room)
        else:
            room.revision += 1
        self.update_presence(room)

    def abandon(self, room: ArcadeRoom, player_id: str) -> bool:
        player = room.player(player_id)
        engine = self.engine(room.game_key)
        if not self.is_active(room):
            self.leave(room, player_id)
            return False
        if engine.max_players == 1:
            self._drop_room(room)
            logger.info(
                "Solo room abandoned",
                extra={
                    "action": "abandon",
                    "event": "room.abandoned",
                    "game_key": room.game_key,
                    "player_id": player.id,
                    "room_code": room.code,
                },
            )
            return False

        handler = getattr(engine, "manual_forfeit", None)
        if handler is not None:
            forfeited = handler(room, player) is not False
        else:
            engine.act(room, player, "resign", {})
            forfeited = True
        player.connected = False
        player.left_room = True
        self._forget_seat(room, player)
        player.disconnect_timeout_handled = True
        player.disconnect_forfeited = forfeited
        player.disconnected_at = None
        room.pending_request = None
        remaining = room.human_players
        if not remaining:
            self._drop_room(room)
        else:
            if room.host_id == player.id:
                room.host_id = min(remaining, key=lambda member: member.seat).id
            self.update_presence(room)
        room.revision += 1
        logger.info(
            "Player abandoned active room",
            extra={
                "action": "abandon",
                "event": "room.abandoned",
                "game_key": room.game_key,
                "player_id": player.id,
                "room_code": room.code,
            },
        )
        return forfeited

    def active_room_for_account(
        self, account_id: str
    ) -> tuple[ArcadeRoom, ArcadePlayer] | None:
        return self._seats.get(account_id)

    @property
    def has_seats(self) -> bool:
        return bool(self._seats)

    def validate_seats(self) -> None:
        count = 0
        for room in self.rooms.values():
            for player in room.human_players:
                seat = self._seats.get(player.account_id)
                if not seat or seat[0] is not room or seat[1] is not player:
                    raise RuntimeError("Missing or inconsistent account seat")
                count += 1
        if count != len(self._seats):
            raise RuntimeError("Orphaned account seat")

    def restore_rooms(self, rooms: dict[str, ArcadeRoom], *, now: datetime) -> None:
        """Discard abandoned snapshots before rebuilding the account index."""
        active: dict[str, ArcadeRoom] = {}
        seats: dict[str, tuple[ArcadeRoom, ArcadePlayer]] = {}
        # Legacy saves can still contain a forfeited player's historical seat.
        for room in sorted(
            rooms.values(), key=lambda item: (item.started_at or "", item.revision, item.code)
        ):
            self.update_presence(room, now=now)
            players = room.human_players
            if not players or self._expired(room, now):
                self._log_expiry(room)
                continue
            active[room.code] = room
            for player in players:
                if not player.account_id or player.account_id in seats:
                    raise ValueError("Invalid or duplicated active account seat")
                seats[player.account_id] = (room, player)
        self.rooms, self._seats = active, seats

    def _forget_seat(self, room: ArcadeRoom, player: ArcadePlayer) -> None:
        # Pruning results of an earlier game must never release a newer seat.
        seat = self._seats.get(player.account_id)
        if seat is not None and seat[0] is room and seat[1] is player:
            del self._seats[player.account_id]

    def _drop_room(self, room: ArcadeRoom) -> None:
        if self.rooms.get(room.code) is not room:
            return
        for player in room.players:
            self._forget_seat(room, player)
        self.rooms.pop(room.code, None)

    def kick(self, room: ArcadeRoom, actor_id: str, target_id: str) -> None:
        if room.phase != "lobby":
            raise ArcadeRoomError("只能移除等待中的玩家")
        if room.host_id != actor_id:
            raise ArcadeRoomError("只有房主可以移除玩家")
        if actor_id == target_id:
            raise ArcadeRoomError("房主不能移除自己，请使用解散房间")
        room.player(target_id)
        self._remove_player(room, target_id)
        room.revision += 1

    def dissolve(self, room: ArcadeRoom, actor_id: str) -> None:
        if room.phase != "lobby":
            raise ArcadeRoomError("游戏开始后不能直接解散，请使用认输")
        if room.host_id != actor_id:
            raise ArcadeRoomError("只有房主可以解散房间")
        self._drop_room(room)

    def update_options(
        self,
        room: ArcadeRoom,
        actor_id: str,
        options: dict[str, Any],
    ) -> None:
        engine = self.engine(room.game_key)
        option_guard = getattr(engine, "can_update_options", None)
        if option_guard is not None and not option_guard(room):
            raise ArcadeRoomError("只能在等待房间修改规则")
        if room.phase not in {"lobby", "finished"}:
            raise ArcadeRoomError("对局进行中不能修改规则")
        if room.host_id != actor_id:
            raise ArcadeRoomError("只有房主可以修改规则")
        normalized = self._room_options(engine, options)
        if not normalized.get("allowGuests", True) and any(
            player.is_guest and not player.left_room for player in room.players
        ):
            raise ArcadeRoomError("房间中已有游客，不能关闭游客准入")
        if any(player.is_bot for player in room.players):
            candidate = replace(room, options=normalized)
            availability = self.bots.availability(candidate, engine)
            if not availability.available:
                raise ArcadeRoomError(
                    availability.reason or "当前规则不支持 AI 玩家"
                )
        if room.phase == "finished":
            self._prepare_lobby(room)
        elif room.options != normalized:
            room.reset_lobby_consent()
        room.options = normalized
        room.listed = normalized.get(
            "listed", getattr(engine, "public_rooms", True)
        )
        room.revision += 1

    def set_ready(self, room: ArcadeRoom, actor_id: str, ready: bool) -> None:
        player = room.player(actor_id)
        if room.phase != "lobby" or not player.connected or player.left_room:
            raise ArcadeRoomError("请在等待房间内准备")
        if actor_id == room.host_id or player.is_bot:
            raise ArcadeRoomError("房主和 AI 无需准备")
        if player.ready != ready:
            player.ready = ready
            room.revision += 1

    def start(
        self, room: ArcadeRoom, actor_id: str, *, loaded_save: dict[str, Any] | None = None,
    ) -> None:
        engine = self.engine(room.game_key)
        if room.host_id != actor_id:
            raise ArcadeRoomError("只有房主可以开始游戏")
        if room.phase != "lobby":
            raise ArcadeRoomError("当前不能开始游戏")
        if any(player.is_bot for player in room.players):
            availability = self.bots.availability(room, engine)
            if not availability.available:
                raise ArcadeRoomError(
                    availability.reason or "当前规则不支持 AI 玩家"
                )
        if not engine.min_players <= len(room.players) <= engine.max_players:
            if engine.min_players == engine.max_players:
                raise ArcadeRoomError(f"该游戏需要 {engine.min_players} 名玩家")
            raise ArcadeRoomError(
                f"该游戏需要 {engine.min_players}–{engine.max_players} 名玩家"
            )
        if not room.players_ready:
            raise ArcadeRoomError("请等待所有玩家在线并准备后再开始")
        self._start_round(
            room, engine, first_round=room.round_number == 0, loaded_save=loaded_save,
        )
        room.revision += 1

    def act(
        self,
        room: ArcadeRoom,
        player_id: str,
        action: str,
        payload: dict[str, Any],
    ) -> None:
        engine = self.engine(room.game_key)
        if action == "add_ai":
            self.add_ai_player(
                room,
                player_id,
                difficulty=payload.get("difficulty"),
            )
            return
        self._apply_game_action(room, engine, player_id, action, payload)
        # Lightweight in-process bots can finish immediately. Engines that
        # expose the asynchronous provider are driven by ArcadeRealtime after
        # the room lock is released.
        self._advance_ai_players(room, engine)

    def add_ai_player(
        self,
        room: ArcadeRoom,
        actor_id: str,
        *,
        difficulty: Any = None,
    ) -> ArcadePlayer:
        engine = self.engine(room.game_key)
        if not self.bots.supports(engine):
            raise ArcadeRoomError("这个游戏暂时没有接入 AI")
        if room.phase != "lobby":
            raise ArcadeRoomError("只能在等待房间添加 AI 玩家")
        if room.host_id != actor_id:
            raise ArcadeRoomError("只有房主可以添加 AI 玩家")
        if len(room.players) >= engine.max_players:
            raise ArcadeRoomError("房间已经满员")
        availability = self.bots.availability(room, engine)
        if not availability.available:
            raise ArcadeRoomError(
                availability.reason or "当前规则不支持 AI 玩家"
            )
        if difficulty is not None and not isinstance(difficulty, str):
            raise ArcadeRoomError("AI 难度格式不正确")
        try:
            player = self.bots.add_player(
                room,
                engine,
                difficulty=difficulty,
            )
        except ValueError as error:
            raise ArcadeRoomError(str(error)) from error
        room.revision += 1
        return player

    def apply_bot_action(
        self,
        room: ArcadeRoom,
        selected: BotAction,
    ) -> None:
        self._apply_bot_action(room, self.engine(room.game_key), selected)

    def _advance_ai_players(
        self,
        room: ArcadeRoom,
        engine: GameEngine,
    ) -> int:
        return self.bots.advance(
            room,
            engine,
            lambda selected: self._apply_bot_action(
                room,
                engine,
                selected,
            ),
        )

    def _apply_bot_action(
        self,
        room: ArcadeRoom,
        engine: GameEngine,
        selected: BotAction,
    ) -> None:
        self._apply_game_action(
            room,
            engine,
            selected.player_id,
            selected.action,
            dict(selected.payload),
        )

    def _apply_game_action(
        self,
        room: ArcadeRoom,
        engine: GameEngine,
        player_id: str,
        action: str,
        payload: dict[str, Any],
    ) -> None:
        allowed_phases = getattr(engine, "action_phases", ACTIVE_GAME_PHASES)
        if room.phase not in allowed_phases:
            raise ArcadeRoomError("当前不能进行这个操作")
        if room.pending_request is not None and action != "resign":
            raise ArcadeRoomError("请先处理当前申请")
        player = room.player(player_id)
        should_track_undo = (
            action in game_undo_actions(room.game_key)
            and room.phase == "playing"
        )
        undo_guard = getattr(engine, "should_track_undo", None)
        if should_track_undo and undo_guard is not None:
            should_track_undo = undo_guard(room, action)
        previous_state = copy.deepcopy(room.state) if should_track_undo else None
        engine.act(room, player, action, payload)
        if previous_state is not None:
            room.undo_history.append(
                ArcadeUndoEntry(player_id=player.id, state=previous_state)
            )
            room.undo_history = room.undo_history[-MAX_UNDO_HISTORY:]
        room.pending_request = None
        room.revision += 1

    def restart(self, room: ArcadeRoom, actor_id: str) -> None:
        if room.phase != "finished":
            raise ArcadeRoomError("本局尚未结束")
        player = room.player(actor_id)
        engine = self.engine(room.game_key)
        self._prune_departed_players(room)
        if player not in room.players:
            raise ArcadeRoomError("你已经退出这个房间")
        if len(room.players) < engine.min_players:
            self._prepare_lobby(room)
            return
        restart_handler = getattr(engine, "restart", None)
        if restart_handler is not None:
            room.stats_eligible = not any(
                member.is_guest for member in room.players
            )
            restart_handler(room, player)
            if room.phase == "lobby":
                room.reset_lobby_consent()
            room.revision += 1
            self._advance_ai_players(room, engine)
            return
        votes = room.rematch_ready_ids | {actor_id}
        if all(member.connected and member.id in votes for member in room.human_players):
            self._start_round(room, engine, first_round=False)
        else:
            room.rematch_ready_ids = votes
        room.revision += 1

    def send_chat(
        self, room: ArcadeRoom, player_id: str, content: str
    ) -> ArcadeChatMessage:
        player = room.player(player_id)
        normalized = " ".join(content.strip().split())
        if not normalized:
            raise ArcadeRoomError("消息不能为空")
        if len(normalized) > MAX_CHAT_LENGTH:
            raise ArcadeRoomError(f"消息最多 {MAX_CHAT_LENGTH} 个字符")
        message = ArcadeChatMessage(
            id=secrets.token_urlsafe(10),
            sender_id=player.id,
            sender_name=player.name,
            content=normalized,
        )
        room.chat_messages.append(message)
        room.chat_messages = room.chat_messages[-MAX_CHAT_MESSAGES:]
        room.revision += 1
        return message

    def request_game_action(
        self,
        room: ArcadeRoom,
        player_id: str,
        kind: ArcadeGameRequestKind,
    ) -> bool:
        player = room.player(player_id)
        engine = self.engine(room.game_key)
        if room.pending_request is not None:
            raise ArcadeRoomError("已经有一项申请等待处理")
        if kind == "undo":
            if room.phase != "playing":
                raise ArcadeRoomError("当前不能发起这个申请")
            if not game_supports_undo(room.game_key):
                raise ArcadeRoomError("这个游戏不支持悔棋")
            if not room.options.get("allowUndo", True):
                raise ArcadeRoomError("本房间没有开启悔棋")
            if not can_undo_for_player(room, player.id):
                raise ArcadeRoomError("当前还没有可以撤回的操作")
        elif kind == "draw":
            if room.phase != "playing":
                raise ArcadeRoomError("当前不能发起这个申请")
            if not game_supports_draw(room.game_key):
                raise ArcadeRoomError("这个游戏不支持和棋申请")
            if not room.options.get("allowDraw", True):
                raise ArcadeRoomError("本房间没有开启和棋申请")
        elif kind == "score":
            if room.phase != "playing":
                raise ArcadeRoomError("当前不能发起这个申请")
            if not game_supports_score_request(room.game_key):
                raise ArcadeRoomError("这个游戏不支持点目申请")
            if not callable(getattr(engine, "accept_score_request", None)):
                raise ArcadeRoomError("这个游戏没有实现点目申请")
        elif kind == "end_table":
            if engine.max_players <= 1:
                raise ArcadeRoomError("单人挑战不需要申请结束本桌")
            if not self.is_active(room):
                raise ArcadeRoomError("当前没有进行中的牌桌或对局")
            if player.id not in request_voter_ids(room, engine, kind):
                raise ArcadeRoomError("只有仍在本桌的玩家可以发起申请")
        else:
            raise ArcadeRoomError("不支持这个申请")
        if kind == "undo" and any(
            member.is_bot for member in room.players if member.id != player.id
        ):
            self._undo_to_before_player_action(room, player.id)
            room.revision += 1
            return False
        request = ArcadeGameRequest(
            kind=kind,
            requester_id=player_id,
            approved_player_ids={player.id},
        )
        room.pending_request = request
        if kind in {"score", "end_table"} and request_voter_ids(
            room,
            engine,
            kind,
        ) <= {player.id}:
            return self._complete_game_request(
                room,
                engine,
                request,
            )
        room.revision += 1
        return False

    def resolve_game_request(
        self, room: ArcadeRoom, player_id: str, accept: bool
    ) -> bool:
        request = room.pending_request
        if request is None:
            raise ArcadeRoomError("当前没有等待处理的申请")
        player = room.player(player_id)
        if request.requester_id == player_id:
            if accept:
                raise ArcadeRoomError("申请需要由其他玩家确认")
            room.pending_request = None
            room.revision += 1
            return False
        engine = self.engine(room.game_key)
        voters = request_voter_ids(room, engine, request.kind)
        if player.id not in voters:
            raise ArcadeRoomError("你不需要参与这项申请")
        if not accept:
            room.pending_request = None
            room.revision += 1
            return False
        if player.id in request.approved_player_ids:
            raise ArcadeRoomError("你已经同意这项申请")
        request.approved_player_ids.add(player.id)
        if not voters <= request.approved_player_ids:
            room.revision += 1
            return False

        return self._complete_game_request(room, engine, request)

    def _complete_game_request(
        self,
        room: ArcadeRoom,
        engine: GameEngine,
        request: ArcadeGameRequest,
    ) -> bool:
        room.pending_request = None
        if request.kind == "draw":
            room.finish("draw", [], "双方同意和棋")
        elif request.kind == "undo":
            if not room.undo_history:
                raise ArcadeRoomError("当前没有可以撤回的操作")
            room.state = undo_entry_state(room.undo_history.pop())
        elif request.kind == "score":
            handler = getattr(engine, "accept_score_request", None)
            if not callable(handler):
                raise ArcadeRoomError("这个游戏没有实现点目申请")
            handler(room)
        elif request.kind == "end_table":
            checkpoint = getattr(engine, "checkpoint_room", None)
            if callable(checkpoint):
                checkpoint(room, required=True)
            self._prepare_lobby(room)
            return True
        else:
            raise ArcadeRoomError("不支持这个申请")
        room.revision += 1
        return False

    @staticmethod
    def _undo_to_before_player_action(
        room: ArcadeRoom, player_id: str
    ) -> None:
        target_index = next(
            (
                index
                for index in range(len(room.undo_history) - 1, -1, -1)
                if isinstance(room.undo_history[index], ArcadeUndoEntry)
                and room.undo_history[index].player_id == player_id
            ),
            None,
        )
        if target_index is None:
            raise ArcadeRoomError("当前还没有可以撤回的操作")
        while len(room.undo_history) > target_index:
            room.state = undo_entry_state(room.undo_history.pop())

    def get_room(self, code: str) -> ArcadeRoom:
        normalized = code.strip().upper()
        room = self.rooms.get(normalized)
        if room is None:
            raise ArcadeRoomError("没有找到这个房间")
        return room

    def engine(self, game_key: str) -> GameEngine:
        try:
            return self.engines[game_key]
        except KeyError as exc:
            raise ArcadeRoomError("暂不支持这个游戏") from exc

    def update_presence(
        self, room: ArcadeRoom, *, now: datetime | None = None
    ) -> None:
        current = now or datetime.now(timezone.utc)
        was_all_offline = room.all_humans_offline_since is not None
        if room.phase == "playing" and any(not p.connected for p in room.human_players):
            checkpoint = getattr(self.engines.get(room.game_key), "checkpoint_room", None)
            if callable(checkpoint):
                checkpoint(room)
        for player in room.players:
            if not player.connected:
                player.ready = False
                room.rematch_ready_ids.discard(player.id)
            if not hasattr(player, "disconnected_at"):
                player.disconnected_at = None
            if not hasattr(player, "disconnect_forfeited"):
                player.disconnect_forfeited = False
            if not hasattr(player, "disconnect_timeout_handled"):
                player.disconnect_timeout_handled = False
        if room.has_online_humans:
            room.all_humans_offline_since = None
            for player in room.players:
                if player.connected:
                    player.disconnected_at = None
                elif (
                    player.is_seated_human
                    and not player.disconnect_timeout_handled
                    and (was_all_offline or player.disconnected_at is None)
                ):
                    # When someone returns to a fully offline room, every
                    # player still away receives a fresh reconnect window.
                    player.disconnected_at = current
            host = room.player(room.host_id)
            if room.phase in {"lobby", "finished"} and not host.connected:
                if room.host_offline_since is None:
                    room.host_offline_since = current
            else:
                room.host_offline_since = None
            return
        room.host_offline_since = None
        for player in room.players:
            if not player.disconnect_timeout_handled:
                # Individual forfeits are suspended while nobody is online.
                player.disconnected_at = None
        if room.all_humans_offline_since is None:
            room.all_humans_offline_since = current

    def offline_expires_at(self, room: ArcadeRoom) -> datetime | None:
        """Only the last human's disconnect starts a room-wide deadline."""
        since = room.all_humans_offline_since
        if since is None or room.has_online_humans:
            return None
        if room.phase == "lobby":
            return since + LOBBY_RETENTION
        if room.phase == "finished":
            return since + FINISHED_RETENTION
        engine = self.engines.get(room.game_key)
        if engine is not None and engine.max_players == 1:
            return since + SOLO_RETENTION
        return since + MULTIPLAYER_RETENTION

    def _expired(self, room: ArcadeRoom, now: datetime) -> bool:
        deadline = self.offline_expires_at(room)
        return deadline is not None and now >= deadline

    def ensure_not_expired(self, room: ArcadeRoom) -> None:
        # A reconnect between the deadline and the next sweep cannot revive a room.
        if self._expired(room, datetime.now(timezone.utc)):
            raise ArcadeRoomError("房间已到期，请重新开房")

    @staticmethod
    def _log_expiry(room: ArcadeRoom) -> None:
        logger.info(
            "Offline room expired",
            extra={
                "event": "room.expired",
                "game_key": room.game_key,
                "room_code": room.code,
                "phase": room.phase,
            },
        )

    def maintain(
        self,
        *,
        now: datetime | None = None,
        disconnect_grace: timedelta = DISCONNECT_FORFEIT_GRACE,
        host_grace: timedelta = HOST_TRANSFER_GRACE,
    ) -> list[ArcadeRoom]:
        current = now or datetime.now(timezone.utc)
        changed: list[ArcadeRoom] = []
        for room in list(self.rooms.values()):
            # Binding a returning socket holds the lock across network awaits.
            # The presence check and removal below run without yielding.
            if room.lock.locked():
                continue
            previous_revision = room.revision
            try:
                self._maintain_room(room, current, disconnect_grace, host_grace)
            except Exception:
                # An engine failure must not delay expiry for unrelated rooms.
                logger.exception(
                    "Room maintenance failed",
                    extra={
                        "event": "room.maintenance_failed",
                        "room_code": room.code,
                        "game_key": room.game_key,
                    },
                )
            if room.revision != previous_revision or self.rooms.get(room.code) is not room:
                changed.append(room)
        return changed

    def _maintain_room(
        self,
        room: ArcadeRoom,
        now: datetime,
        disconnect_grace: timedelta,
        host_grace: timedelta,
    ) -> None:
        self.update_presence(room, now=now)
        if room.all_humans_offline_since is not None:
            if self._expired(room, now):
                self._drop_room(room)
                self._log_expiry(room)
            return

        if self.is_active(room):
            self._resolve_disconnects(room, now - disconnect_grace)
        elif room.host_offline_since and room.host_offline_since <= now - host_grace:
            self._transfer_host(room)

    def _resolve_disconnects(self, room: ArcadeRoom, cutoff: datetime) -> None:
        expired = sorted(
            (
                player
                for player in room.human_players
                if not player.connected
                and not player.disconnect_timeout_handled
                and player.disconnected_at is not None
                and player.disconnected_at <= cutoff
            ),
            key=lambda player: (player.disconnected_at, player.seat),
        )
        for player in expired:
            if not self.is_active(room):
                break
            self._forfeit_disconnected_player(room, player)

    @staticmethod
    def _transfer_host(room: ArcadeRoom) -> None:
        # update_presence guarantees an offline host and an online successor.
        successor = min(
            (player for player in room.human_players if player.connected),
            key=lambda player: player.seat,
        )
        room.host_id = successor.id
        room.host_offline_since = None
        room.revision += 1

    def _start_round(
        self,
        room: ArcadeRoom,
        engine: GameEngine,
        *,
        first_round: bool,
        loaded_save: dict[str, Any] | None = None,
    ) -> None:
        # Engines can reject a lineup after inspecting their own rules. Stage
        # the entire transition so a failure preserves seats, consent and IDs.
        players = [
            replace(
                player,
                ready=False,
                disconnected_at=None,
                disconnect_timeout_handled=False,
                disconnect_forfeited=False,
            )
            for player in room.players
        ]
        if len(players) > 1 and not getattr(engine, "manages_seating", False):
            if not first_round:
                players = players[1:] + players[:1]
            elif room.options.get("firstPlayer", "random") == "host":
                players.sort(key=lambda player: player.id != room.host_id)
            else:
                self.rng.shuffle(players)
            for seat, player in enumerate(players):
                player.seat = seat

        candidate = replace(
            room,
            players=players,
            options=copy.deepcopy(room.options),
            state=copy.deepcopy(room.state),
            game_id=secrets.token_urlsafe(16),
            started_at=utc_now_iso(),
            ended_at=None,
            winner=None,
            winner_player_ids=[],
            win_reason=None,
            recorded=False,
            stats_eligible=not any(player.is_guest for player in players),
            round_number=room.round_number + 1,
            rematch_ready_ids=set(),
            pending_request=None,
            undo_history=[],
            chat_messages=list(room.chat_messages),
        )
        if loaded_save is None:
            engine.start(candidate)
        else:
            engine.start(candidate, loaded_save=loaded_save)
        self._advance_ai_players(candidate, engine)
        room.commit_round(candidate)

    def _prepare_lobby(self, room: ArcadeRoom) -> None:
        # Departed players belong to the previous match's results only.
        # Keep disconnected players who still have a seat.
        self._prune_departed_players(room)
        room.state = self.engine(room.game_key).initial_state()
        room.phase = "lobby"
        room.game_id = None
        room.reset_lobby_consent()
        room.started_at = None
        room.ended_at = None
        room.winner = None
        room.winner_player_ids = []
        room.win_reason = None
        room.recorded = False
        room.stats_eligible = not any(
            player.is_guest for player in room.players
        )
        room.round_number = 0
        room.rematch_ready_ids.clear()
        room.pending_request = None
        room.undo_history.clear()
        for player in room.players:
            player.disconnected_at = None
            player.disconnect_timeout_handled = False
            player.disconnect_forfeited = False
        room.revision += 1

    def is_active(self, room: ArcadeRoom) -> bool:
        """Use the game's active phases for membership and exit decisions."""
        return game_is_active(room, self.engine(room.game_key))

    def _forfeit_disconnected_player(
        self,
        room: ArcadeRoom,
        player: ArcadePlayer,
    ) -> None:
        engine = self.engine(room.game_key)
        handler = getattr(engine, "disconnect_timeout", None)
        if handler is None:
            engine.act(room, player, "resign", {})
            forfeited = True
        else:
            forfeited = handler(room, player) is not False
        player.disconnect_timeout_handled = True
        player.disconnect_forfeited = forfeited
        player.disconnected_at = None
        room.pending_request = None
        if forfeited and room.phase == "finished":
            if room.winner == "draw":
                room.win_reason = (
                    f"{player.name} 掉线超过 10 分钟，当前阶段本局取消"
                )
            else:
                room.win_reason = (
                    f"{player.name} 掉线超过 10 分钟，视为弃权"
                )
        room.revision += 1
        logger.info(
            (
                "Player forfeited after disconnect grace expired"
                if forfeited
                else "Disconnect grace expired with no pending player action"
            ),
            extra={
                "action": "disconnect_timeout",
                "event": (
                    "room.disconnect_forfeit"
                    if forfeited
                    else "room.disconnect_timeout_resolved"
                ),
                "game_key": room.game_key,
                "player_id": player.id,
                "room_code": room.code,
            },
        )

    def _remove_player(self, room: ArcadeRoom, player_id: str) -> None:
        leaving = room.player(player_id)
        leaving.ready = False
        self._forget_seat(room, leaving)
        room.players.remove(leaving)
        room.rematch_ready_ids.discard(player_id)
        if (
            room.pending_request is not None
            and room.pending_request.requester_id == player_id
        ):
            room.pending_request = None
        for index, player in enumerate(room.players):
            player.seat = index
        if room.players and room.host_id == player_id:
            successor = next((p for p in room.players if p.is_seated_human), room.players[0])
            room.host_id = successor.id
        if room.phase in {"lobby", "finished"}:
            room.stats_eligible = not any(
                player.is_guest for player in room.players
            )

    def release_for_switch(
        self, account_id: str, switch_from: ArcadePlayer | None,
    ) -> None:
        # Run only after the destination has passed every admission check.
        # No await separates releasing the confirmed seat and adding the new one.
        active = self.active_room_for_account(account_id)
        if active is None:
            return
        room, player = active
        if player is switch_from:
            self.abandon(room, player.id)
            return
        logger.info(
            "Account already occupies an active room",
            extra={
                "event": "account.active_room_conflict",
                "game_key": room.game_key,
                "room_code": room.code,
            },
        )
        raise ActiveRoomError(room)

    def _prune_departed_players(self, room: ArcadeRoom) -> None:
        departed_ids = {
            player.id for player in room.players if player.left_room
        }
        for player_id in departed_ids:
            self._remove_player(room, player_id)

    def _new_code(self) -> str:
        for _ in range(100):
            code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(4))
            if code not in self.rooms:
                return code
        raise ArcadeRoomError("暂时无法创建房间，请稍后重试")

    @staticmethod
    def _normalize_name(name: str) -> str:
        normalized = " ".join(name.strip().split())
        if not normalized:
            raise ArcadeRoomError("请输入玩家名称")
        if len(normalized) > 12:
            raise ArcadeRoomError("玩家名称最多 12 个字符")
        return normalized

    @staticmethod
    def _normalize_room_name(name: str | None) -> str | None:
        if name is None:
            return None
        normalized = " ".join(name.strip().split())
        if not normalized:
            return None
        if len(normalized) > MAX_ROOM_NAME_LENGTH:
            raise ArcadeRoomError(
                f"房间名称最多 {MAX_ROOM_NAME_LENGTH} 个字符"
            )
        return normalized

    @staticmethod
    def _room_options(
        engine: GameEngine, options: dict[str, Any]
    ) -> dict[str, Any]:
        normalized: dict[str, Any] = {}
        definition = game_registration(engine.key)
        if definition is not None and not definition.capabilities.spectators:
            allow_spectators = False
        else:
            allow_spectators = options.get("allowSpectators", True)
            if not isinstance(allow_spectators, bool):
                raise ArcadeRoomError("观战设置格式不正确")
        normalized["allowSpectators"] = allow_spectators
        if engine.max_players > 1:
            supports_guests = (
                definition.capabilities.guests
                if definition is not None
                else True
            )
            if supports_guests:
                allow_guests = options.get("allowGuests", True)
                if not isinstance(allow_guests, bool):
                    raise ArcadeRoomError("游客准入设置格式不正确")
            else:
                allow_guests = False
            normalized["allowGuests"] = allow_guests
        supports_first_player = (
            definition.capabilities.first_player
            if definition is not None
            else getattr(engine, "uses_first_player", True)
        )
        if engine.max_players > 1 and supports_first_player:
            first_player = options.get("firstPlayer", "random")
            if first_player not in FIRST_PLAYER_MODES:
                raise ArcadeRoomError("请选择随机先手或房主先手")
            normalized["firstPlayer"] = first_player
        if game_supports_undo(engine.key):
            allow_undo = options.get("allowUndo", True)
            if not isinstance(allow_undo, bool):
                raise ArcadeRoomError("悔棋设置格式不正确")
            normalized["allowUndo"] = allow_undo
        if game_supports_draw(engine.key):
            allow_draw = options.get("allowDraw", True)
            if not isinstance(allow_draw, bool):
                raise ArcadeRoomError("和棋设置格式不正确")
            normalized["allowDraw"] = allow_draw
        normalizer = getattr(engine, "room_options", None)
        if normalizer is not None:
            normalized.update(normalizer(options))
        return normalized


ACTION_ERRORS = (ArcadeRoomError, GameRuleError, KeyError)
