from __future__ import annotations

import logging
import secrets
import time
from copy import deepcopy
from dataclasses import dataclass, field, replace
from typing import Any, Iterable

from backend.app.arcade.models import ArcadePlayer, ArcadeRoom
from backend.app.db_async import run_db
from backend.app.games.base import GameRuleError

from .progress import (
    AUTOSAVE_TICKS,
    FOUNDER_POOL_SIZE,
    PLANETS,
    Progress,
    checkpoint,
    lookup,
    unpack,
    valid_picks,
)
from .saves import DeepwildSaves
from .simulation import close_worker, simulate


logger = logging.getLogger(__name__)
MAX_PENDING_PER_SEAT = 12
MAX_FAILURES = 3
PLANS = frozenset(
    "camp ladder torch wall insulated cooler heatpipe radiator collector turbine "
    "fire farm ranch door bed kitchen locker wire heavywire "
    "mill battery lamp desk bench vent scrubber gasgen "
    "gaspump duct insulatedduct radiantduct gasfilter gasout "
    "pump pipe insulatedpipe radiantpipe outlet turret beacon".split()
)
ORDER_KEYS = PLANS.union(
    {"dig", "gather", "priority", "erase", "remove", "unpipe", "unduct", "unwire", "unheatpipe"}
)
# The simulation checks which of these modes the selected device accepts.
GAS_MODES = frozenset(
    "oxygen carbon methane hydrogen chlorine natural steam polluted nitrogen sulfide ammonia rest auto".split()
)
LIQUID_MODES = frozenset({"auto", "water", "sewage", "brine", "oil", "lava", "lox", "lhydrogen", "acid", "metal"})


def _integer(value: Any, upper: int) -> bool:
    return type(value) is int and 0 <= value < upper


def _wildlife_id(value: Any) -> bool:
    return type(value) is int and 0 < value < 2**31


def _point(value: Any) -> bool:
    return (
        isinstance(value, dict)
        and value.keys() == {"x", "y"}
        and _integer(value["x"], 224)
        and _integer(value["y"], 114)
    )


def _valid_command(command: dict[str, Any]) -> bool:
    """Only pass small, well-shaped inputs. The simulation owns game rules."""
    if not isinstance(command, dict) or len(command) > 7:
        return False
    if "planet" in command and not _integer(command["planet"], len(PLANETS)):
        return False
    kind, key = command.get("type"), command.get("key")
    fields = command.keys() - {"type", "planet"}
    value = command.get("value")
    if not isinstance(kind, str) or ("key" in command and not isinstance(key, str)):
        return False
    if kind in {"eat", "feed", "starter", "continue", "recover"}:
        return not fields
    if kind in {"shuffle", "random", "launch"}:
        return command.keys() == {"type"}
    if kind == "pick":
        return command.keys() == {"type", "look"} and _integer(command["look"], FOUNDER_POOL_SIZE)
    if kind in {"pass", "recruit"}:
        return fields == {"look"} and _integer(command["look"], 2**31)
    if kind == "speed":
        return fields == {"value"} and _integer(value, 3)
    if kind == "travel":
        return fields == {"id"} and _integer(command["id"], len(PLANETS))
    if kind == "capture":
        return fields == {"id"} and _wildlife_id(command["id"])
    if kind == "gear":
        return fields == {"key"} and key in {"axe", "tank", "blade", "coat", "compass"}
    if kind == "trait":
        return fields == {"key"} and key in {"miner", "cook", "scout", "guard"}
    if kind == "option":
        return (
            fields == {"key", "value"}
            and key in {"assist", "auto", "mining"}
            and isinstance(value, bool)
        )
    if kind in {"priority", "train", "talent", "preset"}:
        if not _integer(command.get("id"), 224 * 114):
            return False
        if kind == "preset":
            return fields == {"id"}
        if kind == "train":
            return fields == {"id", "key"} and key in {"dig", "build", "gather", "service"}
        if kind == "talent":
            return (
                fields == {"id", "key", "value"}
                and key in {"stride", "breath", "rest", "ration", "miner", "mason", "botany", "mentor"}
                and isinstance(value, bool)
            )
        return (
            fields == {"id", "key", "value"}
            and key in {"dig", "build", "gather", "tend", "cook", "power", "study"}
            and _integer(value, 6)
        )
    if kind == "assign":
        return (
            fields == {"key", "from", "to"}
            and key in ORDER_KEYS
            and _point(command["from"])
            and _point(command["to"])
        )
    if not _integer(command.get("x"), 224) or not _integer(command.get("y"), 114):
        return False
    if kind == "husbandry":
        if fields != {"x", "y", "key", "value"}:
            return False
        if key == "breed":
            return isinstance(value, bool)
        return isinstance(value, str) and (
            (key == "crop" and value in {"grain", "frost", "cap", "salt", "fodder", "ember"})
            or (key == "species" and value in {"puff", "beetle", "glider"})
        )
    if kind == "settemp":
        return (
            fields == {"x", "y", "value"}
            and type(value) is int
            and value in {-265, -200, -10, 8, 22, 30}
        )
    if kind in {"gasmode", "liquidmode"}:
        return (
            fields == {"x", "y", "value"}
            and isinstance(value, str)
            and value in (GAS_MODES if kind == "gasmode" else LIQUID_MODES)
        )
    if "value" in fields and not isinstance(value, bool):
        return False
    if kind in {"drop", "boost"}:
        if kind == "boost" and "value" not in fields:
            return False
        if key == "build":
            plan = command.get("plan")
            if not isinstance(plan, str) or plan not in PLANS:
                return False
            fields.remove("plan")
        elif key == "capture":
            if not _wildlife_id(command.get("id")):
                return False
            fields.remove("id")
        elif key not in {"dig", "gather", "remove"}:
            return False
        return fields <= {"x", "y", "key", "value"}
    if fields - {"x", "y", "key", "value"}:
        return False
    if kind == "power":
        return key in {"reset", "fuel"} or (key in {"off", "coal"} and "value" in fields)
    if kind in {"pump", "gaspump"}:
        return key == "fuel" or (key == "closed" and "value" in fields)
    return False


@dataclass
class DeepwildState:
    progress: Progress | None = None
    seed: int = 0
    hard: bool = False
    tick: int = 0
    packet: str = field(default="", repr=False)
    picks: list[int | None] = field(default_factory=lambda: [None] * 4)
    # Old pickled rooms have either empty slots or an already-running pair.
    awaiting_launch: bool = False
    speed: int = 1
    panel: str = ""
    dead: bool = False
    won: bool = False
    errors: list[str] = field(default_factory=lambda: ["", ""])
    actions: list[list[Any]] = field(default_factory=list)
    failures: int = 0

    @property
    def drafting(self) -> bool:
        return self.awaiting_launch or None in self.picks


def _online(room: ArcadeRoom) -> list[bool]:
    online = [False, False]
    for player in room.players:
        if player.is_seated_human and player.connected:
            online[player.seat] = True
    return online


def _validate_frame(frame: dict[str, Any]) -> None:
    picks, errors = frame["picks"], frame["errors"]
    if not (
        isinstance(frame["packet"], str)
        and frame["packet"]
        and valid_picks(picks, drafting=frame["summary"] is None)
        and isinstance(errors, list)
        and len(errors) == 2
        and all(isinstance(error, str) for error in errors)
        and _integer(frame["speed"], 3)
        and frame["panel"] in ("", "death", "victory")
        and isinstance(frame["dead"], bool)
        and isinstance(frame["won"], bool)
    ):
        raise ValueError("Invalid simulation response")


class DeepwildEngine:
    key = "deepwild"
    name = "深境纪元"
    min_players = max_players = 2
    manages_seating = True
    realtime_tick_rate = realtime_snapshot_rate = 10

    def __init__(self, saves: DeepwildSaves | None = None) -> None:
        self.saves = saves
        self.async_storage = False

    async def load_save(self, key: object, actor: str) -> dict[str, Any]:
        return await run_db(lookup, self.saves, key, actor)

    def _loaded_save(
        self, key: object, actor: str, loaded: dict[str, Any] | None,
    ) -> dict[str, Any]:
        if loaded is None and not self.async_storage:
            return lookup(self.saves, key, actor)
        if not loaded or loaded["id"] != key or actor not in loaded["members"]:
            raise GameRuleError("无法确认双人存档，请重新载入")
        return loaded

    def prepare_lobby(
        self, room: ArcadeRoom, options: dict[str, Any], existing: Iterable[ArcadeRoom],
        *, loaded_save: dict[str, Any] | None = None,
    ) -> None:
        if "saveId" not in options:
            return
        data = self._loaded_save(options["saveId"], room.host.account_id, loaded_save)
        for other in existing:
            if other.game_key != self.key or other.phase not in {"lobby", "playing"}:
                continue
            if other.state.progress and other.state.progress.id == data["id"]:
                raise GameRuleError("据点已经开房，请刷新双人存档并进入房间")
        room.state.progress = Progress.load(data)
        room.listed = False
        room.name = data["name"]
        room.options.update(
            saveId=data["id"], savedDay=data["day"], planet=data["planet"],
            hard=data["hard"], listed=False,
            allowGuests=any(uid.startswith("guest:") for uid in data["members"]),
        )

    def can_join_room(self, room: ArcadeRoom, account_id: str) -> bool:
        if "saveId" not in room.options:
            return True
        entry = room.state.progress
        return entry is not None and account_id in entry.members

    def can_update_options(self, room: ArcadeRoom) -> bool:
        return "saveId" not in room.options

    def _restore(self, room: ArcadeRoom, data: dict[str, Any]) -> None:
        members = data["members"]
        if sorted(p.account_id for p in room.players) != sorted(members):
            raise GameRuleError("需要原来的两位玩家才能继续据点")
        world = unpack(data)
        # Founder ownership is keyed by original seat, independent of which
        # partner is hosting today's room. Never restore tokens or old sockets.
        room.players.sort(key=lambda p: members.index(p.account_id))
        for seat, player in enumerate(room.players):
            player.seat = seat
        room.state = DeepwildState(
            progress=Progress.load(data), seed=world["seed"], hard=world["hard"],
            tick=1, packet=data["packet"], picks=world["picks"], speed=world["speed"],
            panel=world["panel"], won=bool(world["s"].get("won")),
        )

    def repair_restored_room(self, room: ArcadeRoom) -> None:
        if not self.saves or room.phase != "playing":
            return
        state = room.state
        if state.progress is None:
            state.progress = Progress.new(room)
            return
        # A crash between the SQL commit and the next periodic Redis snapshot
        # must not let an older room overwrite a newer durable checkpoint.
        entry = state.progress
        try:
            record = self.saves.get(entry.id, room.host.account_id)
            if record and record["version"] > entry.version:
                self._restore(room, record)
            elif not record and entry.version:
                self._finish(room, "存档已失效，本次探险已结束")
        except Exception:
            if self.async_storage:
                # A failed SQL read must not turn a recoverable live game into a result.
                raise
            # Keep standalone engine behavior for in-process integrations.
            logger.exception("Cannot recover Deepwild room", extra={"room_code": room.code})
            self._finish(room, "暂时无法恢复据点，请稍后从双人存档重试")

    async def checkpoint_async(self, room: ArcadeRoom, *, required: bool = False) -> None:
        """Write a detached frame while the caller owns the room lock."""
        if not self.saves or room.phase != "playing":
            return
        state = room.state
        entry = state.progress
        if not entry or not entry.summary or state.tick == entry.saved_tick:
            return
        if not required and time.time() < entry.retry_at:
            return
        staged = replace(room, players=[replace(p) for p in room.players], state=deepcopy(state))
        result = staged.state.progress
        try:
            await run_db(checkpoint, self.saves, staged, required=required)
        finally:
            if room.state is state and state.progress is entry:
                entry.version = result.version
                entry.saved_tick = result.saved_tick
                entry.updated_at = result.updated_at
                entry.error = result.error
                entry.retry_at = result.retry_at

    def checkpoint_room(self, room: ArcadeRoom, *, required: bool = False) -> None:
        if not self.saves or room.phase != "playing":
            return
        entry = room.state.progress
        if not entry or not entry.summary:
            return
        if self.async_storage:
            # The realtime caller must finish the write before committing a
            # synchronous seat change. Never fall back to SQL on the event loop.
            if required and entry.saved_tick != room.state.tick:
                raise GameRuleError(entry.error or "据点尚未保存，请稍后重试")
            return
        checkpoint(self.saves, room, required=required)

    def initial_state(self) -> DeepwildState:
        return DeepwildState()

    def room_options(self, options: dict[str, Any]) -> dict[str, Any]:
        planet = options.get("planet", "moss")
        hard = options.get("hard", False)
        listed = options.get("listed", True)
        if planet not in PLANETS:
            raise GameRuleError("请选择苔海星、赤锈星或霜环星")
        if not isinstance(hard, bool):
            raise GameRuleError("绝境模式设置不正确")
        if not isinstance(listed, bool):
            raise GameRuleError("房间公开设置不正确")
        return {"planet": planet, "hard": hard, "listed": listed}

    def start(self, room: ArcadeRoom, *, loaded_save: dict[str, Any] | None = None) -> None:
        if len(room.players) != 2 or {p.seat for p in room.human_players} != {0, 1}:
            raise GameRuleError("双人探险需要两名玩家")
        options = self.room_options(room.options)
        if "saveId" in room.options:
            data = self._loaded_save(room.options["saveId"], room.host.account_id, loaded_save)
            self._restore(room, data)
            # A subsequent rematch is a new expedition with its own save.
            room.options.pop("saveId")
            room.options.pop("savedDay", None)
        else:
            room.state = DeepwildState(
                seed=3 * (1 + secrets.randbelow(333_333_332)) + PLANETS.index(options["planet"]),
                hard=options["hard"],
                progress=Progress.new(room) if self.saves else None,
            )
        room.stats_eligible = False
        room.phase = "playing"

    def act(
        self, room: ArcadeRoom, player: ArcadePlayer, action: str, payload: dict[str, Any]
    ) -> None:
        if (
            room.phase != "playing"
            or not player.is_seated_human
            or not player.connected
            or player not in room.players
        ):
            raise GameRuleError("当前不能操作这次探险")
        if action == "save" and not payload:
            if not self.saves:
                raise GameRuleError("双人存档服务暂时不可用")
            if room.state.actions:
                raise GameRuleError("正在同步工单，请稍后再保存")
            if self.async_storage:
                if not room.state.progress or not room.state.progress.summary:
                    raise GameRuleError("请等两人选好居民并着陆后再保存")
                self.checkpoint_room(room, required=True)
            else:
                checkpoint(self.saves, room, required=True)
            return
        if action != "command" or not _valid_command(payload):
            raise GameRuleError("探险指令格式不正确")
        state: DeepwildState = room.state
        if state.drafting and not all(_online(room)):
            # Never replay unseen selections or spend rerolls on reconnect.
            raise GameRuleError("同伴暂离，请等同伴重连后再选人")
        if sum(seat == player.seat for seat, _ in state.actions) >= MAX_PENDING_PER_SEAT:
            raise GameRuleError("操作过于频繁，请稍后再试")
        state.actions.append([player.seat, deepcopy(payload)])

    async def tick(self, room: ArcadeRoom) -> bool:
        if room.phase != "playing" or not all(_online(room)):
            return False
        state: DeepwildState = room.state
        if not state.actions and (state.drafting or not state.speed or state.panel):
            entry = state.progress
            if entry and entry.error and time.time() >= entry.retry_at:
                await self.checkpoint_async(room)
                return not entry.error
            return False

        # Preserve the last committed packet and its inputs until the worker
        # succeeds. A restarted worker can resume at exactly the same tick.
        actions = state.actions.copy()
        try:
            frame = await simulate(
                room.operation_id, state.tick, state.seed, state.hard, state.packet, actions
            )
            _validate_frame(frame)
        except Exception:
            state.failures += 1
            logger.exception("Deepwild simulation failed", extra={"room_code": room.code})
            if state.failures >= MAX_FAILURES:
                state.errors = ["模拟暂时无法继续，合作探险已结束"] * 2
                self._finish(room, "模拟暂时无法继续，合作探险已结束")
            else:
                state.errors = ["模拟暂时中断，正在重试"] * 2
            return True

        # Socket disconnects can be noticed while the worker is in flight.
        # Discard that step; its cache will resync from the previous packet.
        if room.phase != "playing" or room.state is not state or not all(_online(room)):
            return False
        state.packet = frame["packet"]
        state.picks = frame["picks"]
        state.awaiting_launch = frame["summary"] is None
        state.speed = frame["speed"]
        state.panel = frame["panel"]
        state.dead = frame["dead"]
        state.won = frame["won"]
        state.errors = frame["errors"]
        state.failures = 0
        state.tick += 1
        del state.actions[:len(actions)]
        entry = state.progress
        if entry and self.saves and frame.get("summary"):
            entry.summary = frame["summary"]
            if (not entry.version or state.tick - entry.saved_tick >= AUTOSAVE_TICKS
                    or state.dead or state.panel or (not state.speed and actions)):
                await self.checkpoint_async(room)
        if state.dead and state.hard:
            self._finish(room, "绝境模式下队长阵亡，合作探险已结束")
        return True

    def view(self, room: ArcadeRoom, viewer: ArcadePlayer) -> dict[str, Any]:
        state: DeepwildState = room.state
        return {
            **({"save": state.progress.status()} if state.progress and state.progress.summary else {}),
            "roomCode": room.code,
            "tick": state.tick,
            "revision": room.revision,
            "seed": state.seed,
            "hard": state.hard,
            "picks": state.picks.copy(),
            "packet": state.packet,
            "seat": viewer.seat,
            "online": _online(room),
            "error": state.errors[viewer.seat],
            "speed": state.speed,
        }

    realtime_frame = view

    @staticmethod
    def _finish(room: ArcadeRoom, reason: str) -> None:
        room.state.actions.clear()
        room.finish("draw", [], reason)

    def manual_forfeit(self, room: ArcadeRoom, player: ArcadePlayer) -> bool:
        self.checkpoint_room(room, required=True)
        self._finish(room, f"{player.name} 退出，合作探险已结束")
        return False

    def disconnect_timeout(self, room: ArcadeRoom, player: ArcadePlayer) -> bool:
        self.checkpoint_room(room)
        self._finish(room, f"{player.name} 未能及时重连，合作探险已结束")
        return False

    def player_result(
        self, room: ArcadeRoom, player: ArcadePlayer
    ) -> tuple[str, str, bool]:
        return "explorer", "team", False

    async def close(self) -> None:
        await close_worker()
