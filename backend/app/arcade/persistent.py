"""Account-scoped sockets for durable games. A connection never owns a match seat."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, cast

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from backend.app.accounts import account_store
from backend.app.database import account_sessions
from backend.app.db_async import run_db
from backend.app.games.base import GameRuleError, PersistentEngine
from backend.app.games.persistent import PersistentSession, check_memberships
from backend.app.games.registry import PLUGIN_GAME_REGISTRATIONS


class Request(BaseModel):
    game_key: str = Field(max_length=32)
    action: str = Field(min_length=1, max_length=32)
    payload: dict[str, Any] = Field(default_factory=dict)
    version: int | None = Field(None, ge=0, strict=True)
    space: str | None = Field(None, max_length=32)


@dataclass(frozen=True)
class Presence:
    game: str
    uid: str
    space: str | None


def transact(engine: PersistentEngine, uid: str, fingerprint: str, req: Request, online: set[str]):
    with account_store().engine.begin() as db:
        # A login replacing this session and a final write must have a definite order.
        active = db.scalar(select(account_sessions.c.account_id).where(
            account_sessions.c.account_id == uid, account_sessions.c.token_hash == fingerprint,
            account_sessions.c.expires_at > datetime.now(timezone.utc).replace(tzinfo=None),
        ).with_for_update())
        if active != uid:
            raise GameRuleError("登录状态已失效，请重新登录。")
        ctx = PersistentSession(db, req.game_key, uid, engine.max_players, frozenset(online))
        result = None
        if req.action not in ("open", "sync"):
            if req.version != ctx.me.version or req.space != ctx.me.space:
                return {"ok": False, "errorCode": "STALE", "error": "进度已更新，请重新操作。"}, set()
            result = engine.command(ctx, req.action, req.payload)
        return {
            "ok": True, "version": ctx.me.version, "space": ctx.me.space,
            "snapshot": engine.snapshot(ctx), "result": result,
            "serverTime": time.time_ns() // 1_000_000,
        }, ctx.changed


class PersistentHub:
    def __init__(self):
        self.engines = {
            entry.key: cast(PersistentEngine, entry.create_engine()) for entry in PLUGIN_GAME_REGISTRATIONS
            if entry.availability == "enabled" and entry.launch_mode == "persistent"
        }
        self.connections: dict[str, Presence] = {}
        self.locks = {key: asyncio.Lock() for key in self.engines}

    def check_saves(self) -> None:
        with account_store().engine.connect() as db:
            for key, engine in self.engines.items():
                check_memberships(db, key, engine.max_players)

    async def _refresh(self, sio, game: str, exclude: str, spaces: set, users: set) -> None:
        # Only send invalidations. Every viewer reauthorizes their own projection.
        spaces.discard(None)
        targets = [sid for sid, p in self.connections.items()
                   if sid != exclude and p.game == game and (p.space in spaces or p.uid in users)]
        for sid in targets:
            await sio.emit("persistent:refresh", {"game_key": game}, to=sid)

    async def close(self, sio, sid: str) -> None:
        current = self.connections.pop(sid, None)
        if current and current not in self.connections.values():
            await self._refresh(sio, current.game, sid, {current.space}, set())

    async def request(self, sio, sid, raw, accounts):
        try:
            req = Request.model_validate(raw)
            engine = self.engines.get(req.game_key)
            session = await sio.get_session(sid)
            uid = session.get("account_id")
            fingerprint = session.get("account_session_hash")
            if session.get("is_guest") or not uid or not fingerprint:
                return {"ok": False, "errorCode": "REGISTERED_ONLY", "error": "请先登录大厅注册账号。"}
            if not engine:
                raise GameRuleError("游戏不可用。")
            key = req.game_key
            # The hall has one writer process. Order changes and presence within
            # this plugin without ever taking a match or account membership lock.
            async with self.locks[key]:
                old = self.connections.get(sid)
                if req.action == "close":
                    if old and old.game == key:
                        await self.close(sio, sid)
                    return {"ok": True}
                if req.action != "open" and (not old or old.game != key or old.uid != uid):
                    raise GameRuleError("请重新进入游戏。")
                if accounts.get(sid) != uid:
                    raise GameRuleError("登录状态已失效。")
                online = {p.uid for p in self.connections.values() if p.game == key}
                reply, changed = await run_db(transact, engine, uid, fingerprint, req, online | {uid})
                if not reply["ok"]:
                    return reply
                current = Presence(key, uid, reply["space"])
                if old and old.game != key:
                    await self.close(sio, sid)
                previous = old or next((p for p in self.connections.values() if p.game == key and p.uid == uid), None)
                if accounts.get(sid) == uid:
                    self.connections[sid] = current
                for other, presence in self.connections.items():
                    if presence.game == key and presence.uid == uid:
                        self.connections[other] = current
                if changed or previous != current:
                    await self._refresh(sio, key, sid, {current.space, previous.space if previous else None}, changed)
                return reply
        except ValidationError:
            return {"ok": False, "error": "提交的数据格式不正确。"}
        except GameRuleError as exc:
            return {"ok": False, "error": str(exc)}
