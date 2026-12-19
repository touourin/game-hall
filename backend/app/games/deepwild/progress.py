"""Link ephemeral hall seats to a durable cooperative expedition."""

from __future__ import annotations

import base64
import gzip
import io
import json
import logging
import re
import secrets
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from backend.app.arcade.models import ArcadeRoom
from backend.app.games.base import GameRuleError

from .saves import DeepwildSaves, SaveConflict

logger = logging.getLogger(__name__)
PLANETS = ("moss", "rust", "frost")
FOUNDER_POOL_SIZE = 21
MAX_WORLD_BYTES = 16 * 1024 * 1024
AUTOSAVE_TICKS = 150  # 15 seconds at 10 Hz, regardless of game speed.


def valid_picks(picks: object, *, drafting: bool = False) -> bool:
    """Seats alternate in the four slots. Keep old, already-landed pairs intact."""
    if not isinstance(picks, list) or len(picks) not in (2, 4):
        return False
    legacy = len(picks) == 2
    if legacy and drafting:
        return False
    limit = 6 if legacy else FOUNDER_POOL_SIZE
    chosen = [n for n in picks if n is not None]
    return (
        (drafting or len(chosen) == len(picks))
        and all(type(n) is int and 0 <= n < limit for n in chosen)
        and len(set(chosen)) == len(chosen)
    )


@dataclass
class Progress:
    members: list[str]
    name: str
    id: str = field(default_factory=lambda: secrets.token_hex(16))
    version: int = 0
    saved_tick: int = 0
    updated_at: str = ""
    error: str = ""
    retry_at: float = 0
    summary: dict[str, int] | None = None

    @classmethod
    def new(cls, room: ArcadeRoom) -> Progress:
        members = [p.account_id for p in sorted(room.players, key=lambda p: p.seat)]
        return cls(members, room.name)

    @classmethod
    def load(cls, record: dict[str, Any]) -> Progress:
        return cls(
            record["members"], record["name"], id=record["id"],
            version=record["version"], saved_tick=1, updated_at=record["updatedAt"],
            summary={"day": record["day"], "planet": PLANETS.index(record["planet"]),
                     "crew": record["crew"]},
        )

    def status(self) -> dict[str, Any]:
        return {
            "updatedAt": self.updated_at, "error": self.error, "name": self.name,
            "guest": any(member.startswith("guest:") for member in self.members),
        }


def lookup(store: DeepwildSaves | None, key: object, actor: str) -> dict[str, Any]:
    if not isinstance(key, str) or not re.fullmatch("[0-9a-f]{32}", key):
        raise GameRuleError("双人存档编号无效")
    if store is None:
        raise GameRuleError("双人存档服务暂时不可用")
    try:
        result = store.get(key, actor)
    except Exception as exc:
        logger.exception("Cannot load Deepwild save")
        raise GameRuleError("暂时无法读取据点，请稍后重试") from exc
    if result is None:
        raise GameRuleError("找不到属于你的双人存档，请使用原来的账号")
    return result


def unpack(record: dict[str, Any]) -> dict[str, Any]:
    """Only accept the opaque server checkpoint. No world comes from the client."""
    try:
        encoded = base64.b64decode(record["packet"], validate=True)
        with gzip.GzipFile(fileobj=io.BytesIO(encoded)) as stream:
            raw = stream.read(MAX_WORLD_BYTES + 1)
        if len(raw) > MAX_WORLD_BYTES:
            raise ValueError
        data = json.loads(raw)
        state, picks = data["s"], data["picks"]
        if not (
            state["version"] == 1
            and type(data["seed"]) is int and data["seed"] == state["seed"]
            and data["hard"] is record["hard"] and data["hard"] is state["hard"]
            and valid_picks(picks)
            and type(data["speed"]) is int and data["speed"] in (0, 1, 2)
            and data["panel"] in ("", "death", "victory")
            and not (state.get("dead") and data["hard"])
            and state["w"]["planet"] == PLANETS.index(record["planet"])
            and len(state["colony"]["crew"]) == record["crew"] >= len(picks)
        ):
            raise ValueError
        return data
    except Exception as exc:
        raise GameRuleError("据点存档无法读取，原存档已保留") from exc


def checkpoint(store: DeepwildSaves, room: ArcadeRoom, *, required: bool = False) -> bool:
    """Write one fully simulated frame, without queue, socket or room credentials."""
    state = room.state
    entry: Progress | None = state.progress
    if not entry or not entry.summary or not state.packet or None in state.picks:
        if required:
            raise GameRuleError("请等两人选好居民并着陆后再保存")
        return False
    if state.tick == entry.saved_tick:
        return True
    now = datetime.now(timezone.utc)
    if not required and now.timestamp() < entry.retry_at:
        return False
    try:
        if state.hard and state.dead:
            if entry.version:
                store.retire(entry.id, entry.version, entry.members)
            entry.updated_at = ""
        else:
            roster = sorted(room.players, key=lambda p: p.seat)
            if [p.account_id for p in roster] != entry.members:
                raise SaveConflict
            entry.version = store.write(
                save_id=entry.id, version=entry.version, members=entry.members,
                names=[p.name for p in roster], name=entry.name,
                day=entry.summary["day"], planet=PLANETS[entry.summary["planet"]],
                crew=entry.summary["crew"], hard=state.hard, packet=state.packet,
            )
            entry.updated_at = now.isoformat()
        entry.saved_tick = state.tick
        entry.error = ""
        entry.retry_at = 0
        return True
    except SaveConflict:
        entry.error = "存档已更新或已失效，本次未覆盖，请从大厅重新载入"
    except Exception:
        logger.exception("Deepwild checkpoint failed", extra={"room_code": room.code})
        entry.error = "据点保存失败，请稍后重试"
    entry.retry_at = now.timestamp() + 5
    if required:
        raise GameRuleError(entry.error)
    return False
