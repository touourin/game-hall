"""Authenticated HTTP operations. Socket signals contain no private data."""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from starlette.concurrency import run_in_threadpool

from .accounts import account_store
from .arcade.admission import can_invite_friends
from .arcade.realtime import arcade_realtime
from .friends import FriendError, FriendStore, now_utc, stamp
from .realtime import sio

log = logging.getLogger(__name__)
AccountId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")]
Version = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
Sequence = Annotated[int, Field(strict=True, ge=1, le=2147483647)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Lookup(Input):
    name: str = Field(min_length=1, max_length=12)


class Change(Input):
    peer: AccountId
    version: Version | None = None
    action: Literal["request", "accept", "decline", "cancel", "remove", "block", "unblock"]


class Preferences(Input):
    allowRequests: StrictBool | None = None
    showOnline: StrictBool | None = None
    allowInvites: StrictBool | None = None


class Thread(Input):
    peer: AccountId
    version: Version


class Page(Thread):
    before: Sequence | None = None
    after: Sequence | None = None


class Seen(Thread):
    seq: Sequence


class Send(Thread):
    clientId: str = Field(pattern=r"^[a-f0-9]{32}$")
    text: str = Field(default="", max_length=500)
    invite: StrictBool = False
    lobbyId: str | None = Field(default=None, min_length=1, max_length=64)


def store() -> FriendStore:
    return FriendStore(account_store())


async def signal(*account_ids: str):
    # Never roll back a completed action because a socket disconnected.
    destinations = {
        sid for uid in account_ids for sid in arcade_realtime.account_sids.get(uid, ())
    }
    if not destinations:
        return
    results = await asyncio.gather(
        *(sio.emit("friends:changed", {}, to=sid) for sid in destinations), return_exceptions=True
    )
    if any(isinstance(r, Exception) for r in results):
        log.warning("Friend refresh notification failed")


def invite_target(sender, recipient):
    seat = arcade_realtime.rooms.active_room_for_account(sender)
    if not seat:
        raise FriendError("邀请人已离开房间")
    room, player = seat
    engine = arcade_realtime.rooms.engine(room.game_key)
    if not can_invite_friends(room, player, engine.max_players):
        raise FriendError("房间已满、已开始或邀请人不在线")
    if any(p.account_id == recipient for p in room.players):
        raise FriendError("已经在同一个房间")
    can_join = getattr(engine, "can_join_room", None)
    if callable(can_join) and not can_join(room, recipient):
        raise FriendError("请邀请这个据点原来的搭档")
    return {
        "roomCode": room.code,
        "gameKey": room.game_key,
        "player": player.id,
        "round": room.round_number,
        "lobby": room.operation_id,
    }, engine.name


def install_friends(api: FastAPI, identity):
    router = APIRouter(prefix="/api/friends", tags=["friends"])

    @api.exception_handler(FriendError)
    async def friend_error(_request: Request, exc: FriendError):
        return JSONResponse({"detail": str(exc)}, status_code=exc.status)

    @router.get("")
    async def overview(actor: str = Depends(identity)):
        result = await run_in_threadpool(store().snapshot, actor)
        for person in result["people"]:
            if person.get("online") is not None:
                person["online"] = bool(arcade_realtime.account_sids.get(person["id"]))
        return result

    @router.post("/lookup")
    def lookup(data: Lookup, actor: str = Depends(identity)):
        return {"person": store().lookup(actor, data.name)}

    @router.post("/search")
    def search(data: Lookup, actor: str = Depends(identity)):
        return store().search(actor, data.name)

    @router.patch("/preferences")
    async def preferences(data: Preferences, actor: str = Depends(identity)):
        changes = {
            key: value
            for key, value in (
                ("allow_requests", data.allowRequests),
                ("show_online", data.showOnline),
                ("allow_invites", data.allowInvites),
            )
            if value is not None
        }
        if not changes:
            raise FriendError("请选择隐私设置", 400)
        peers = await run_in_threadpool(store().preferences, actor, changes)
        await signal(actor, *peers)
        return {"ok": True}

    @router.post("/relationship")
    async def relationship(data: Change, actor: str = Depends(identity)):
        changed = await run_in_threadpool(
            store().change, actor, data.peer, data.action, data.version
        )
        if changed:
            await signal(actor, data.peer)
        return {"ok": True}

    @router.post("/history")
    def history(data: Page, actor: str = Depends(identity)):
        if data.before and data.after:
            raise FriendError("只能选择一个翻页方向", 400)
        return store().conversation(actor, data.peer, data.version, data.before, data.after)

    @router.post("/read")
    async def read(data: Seen, actor: str = Depends(identity)):
        if await run_in_threadpool(store().read, actor, data.peer, data.version, data.seq):
            await signal(actor)
        return {"ok": True}

    @router.post("/send")
    async def send(data: Send, actor: str = Depends(identity)):
        body, invitation = data.text, None
        if data.invite:
            if data.text:
                raise FriendError("邀请不能附带自定义消息", 400)
            target, name = invite_target(actor, data.peer)
            if data.lobbyId is not None and data.lobbyId != target["lobby"]:
                raise FriendError("房间已变化，请重新邀请")
            body = f"邀请你一起玩《{name}》"
            invitation = {
                **target,
                "version": data.version,
                "expiresAt": stamp(now_utc() + timedelta(minutes=5)),
            }
        item, created = await run_in_threadpool(
            store().send, actor, data.peer, data.version, data.clientId, body, invitation
        )
        if created:
            await signal(actor, data.peer)
        return item

    @router.post("/invitation")
    async def invitation(data: Seen, actor: str = Depends(identity)):
        saved = await run_in_threadpool(
            store().invitation, actor, data.peer, data.version, data.seq
        )
        target, _ = invite_target(data.peer, actor)
        if any(saved.get(key) != value for key, value in target.items()):
            raise FriendError("好友房间已变化，请重新邀请")
        return {"roomCode": target["roomCode"], "gameKey": target["gameKey"]}

    api.include_router(router)
