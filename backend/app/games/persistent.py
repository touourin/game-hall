"""Transaction-scoped public storage for account-only games outside arcade rooms."""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Any

from sqlalchemy import insert, or_, select, update
from sqlalchemy.engine import Connection

from backend.app.database import (
    persistent_members as members,
    persistent_profiles as profiles,
    persistent_spaces as spaces,
    users,
)
from backend.app.games.base import GameRuleError


def check_memberships(db: Connection, game: str, capacity: int) -> None:
    """Validate both directions of the active-space link before a release reopens."""
    in_space = (members.c.space_id == spaces.c.id) & (members.c.account_id == profiles.c.account_id)
    orphan = select(profiles.c.account_id).where(
        profiles.c.game_key == game, profiles.c.active_space.is_not(None),
        ~select(spaces.c.id).select_from(spaces).join(members, in_space).where(
            spaces.c.id == profiles.c.active_space, spaces.c.game_key == game,
        ).exists(),
    )
    missing_owner = select(spaces.c.id).where(
        spaces.c.game_key == game, ~select(members.c.account_id).where(
            members.c.space_id == spaces.c.id, members.c.account_id == spaces.c.owner, members.c.ordinal == 0,
        ).exists(),
    )
    # The unique (space, ordinal) constraint bounds the number of members.
    invalid = (
        select(spaces.c.id).join(members, members.c.space_id == spaces.c.id)
        .outerjoin(profiles, (profiles.c.account_id == members.c.account_id) & (profiles.c.game_key == game))
        .where(spaces.c.game_key == game, or_(
            members.c.ordinal < 0, members.c.ordinal >= capacity, profiles.c.active_space.is_(None),
        ))
    )
    if any(db.execute(query.limit(1)).first() for query in (orphan, missing_owner, invalid)):
        raise RuntimeError("Persistent game membership mismatch")


@dataclass
class Resident:
    account: str
    name: str
    space: str | None
    data: dict[str, Any]
    version: int


class PersistentSession:
    """The hall owns identity, membership, invitations and transaction boundaries."""

    def __init__(self, connection: Connection, game: str, account: str, capacity: int,
                 online: frozenset[str] = frozenset()):
        self._db = connection
        self._game = game
        self._capacity = capacity
        self.online = online
        self.changed: set[str] = set()
        self._residents: dict[str, Resident] = {}
        self.me = self._load(account)
        self._spaces: dict | None = None

    def _load(self, uid: str) -> Resident:
        if uid not in self._residents:
            row = self._db.execute(
                select(users.c.player_name, profiles.c.active_space, profiles.c.data, profiles.c.version)
                .outerjoin(profiles, (profiles.c.account_id == users.c.id) & (profiles.c.game_key == self._game))
                .where(users.c.id == uid)
            ).one()
            self._residents[uid] = Resident(uid, row.player_name, row.active_space, row.data or {}, row.version or 0)
        return self._residents[uid]

    @property
    def spaces(self) -> dict[str, dict]:
        if self._spaces is None:
            mine = members.alias()
            rows = self._db.execute(
                select(spaces, members.c.account_id)
                .join(mine, mine.c.space_id == spaces.c.id)
                .join(members, members.c.space_id == spaces.c.id)
                .where(spaces.c.game_key == self._game, mine.c.account_id == self.me.account)
                .order_by(spaces.c.id, members.c.ordinal)
            )
            self._spaces = {}
            for row in rows:
                item = self._spaces.setdefault(row.id, {"name": row.name, "owner": row.owner, "members": []})
                item["members"].append(row.account_id)
                if row.owner == self.me.account:
                    item["code"] = row.code
        return self._spaces

    @property
    def group(self) -> dict:
        if self.me.space not in self.spaces:
            raise GameRuleError("请先进入公司。")
        return self.spaces[self.me.space]

    def member(self, uid: str) -> Resident:
        if uid not in self.group["members"]:
            raise GameRuleError("请选择本公司的成员。")
        return self._load(uid)

    def _code(self) -> str:
        while True:
            code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))
            if not self._db.scalar(select(spaces.c.id).where(spaces.c.game_key == self._game, spaces.c.code == code)):
                return code

    def create(self, name: str) -> None:
        sid = secrets.token_hex(16)
        self._db.execute(insert(spaces).values(
            id=sid, game_key=self._game, name=name, owner=self.me.account, code=self._code(),
        ))
        self._enroll(sid, 0)

    def preview(self, code: str, *, confirm: bool = False) -> dict:
        query = select(spaces.c.id, spaces.c.name, users.c.player_name).join(
            users, users.c.id == spaces.c.owner,
        ).where(spaces.c.game_key == self._game, spaces.c.code == code)
        row = self._db.execute(query.with_for_update() if confirm else query).first()
        if not row:
            raise GameRuleError("邀请码无效或已重置，请核对后再试。")
        ids = list(self._db.scalars(select(members.c.account_id).where(members.c.space_id == row.id)))
        exists = self.me.account in ids
        if not exists and len(ids) >= self._capacity:
            raise GameRuleError(f"这家公司已满 {self._capacity} 人，请换一个邀请码。")
        return {"id": row.id, "name": row.name, "creator": row.player_name, "count": len(ids), "exists": exists}

    def join(self, code: str, expected: str) -> None:
        preview = self.preview(code, confirm=True)
        if preview["id"] != expected:
            raise GameRuleError("邀请码已失效，请重新核对。")
        if preview["exists"]:
            self.visit(expected)
        else:
            self._enroll(expected, preview["count"])

    def _enroll(self, sid: str, ordinal: int) -> None:
        self._db.execute(insert(members).values(space_id=sid, account_id=self.me.account, ordinal=ordinal))
        self._spaces = None
        self.visit(sid)

    def visit(self, sid: str) -> None:
        if sid not in self.spaces:
            raise GameRuleError("未找到该公司的成员资格。")
        self.me.space = sid

    def rotate(self) -> None:
        if self.group["owner"] != self.me.account:
            raise GameRuleError("仅创建者可以重置邀请码。")
        self._db.execute(update(spaces).where(
            spaces.c.id == self.me.space, spaces.c.owner == self.me.account, spaces.c.game_key == self._game,
        ).values(code=self._code()))
        self._spaces = None

    def save(self, player: Resident) -> None:
        """Write the complete account state or fail without committing a partial action."""
        if player is not self.me and self.member(player.account) is not player:
            raise GameRuleError("无效的成员。")
        values = dict(data=player.data, active_space=player.space, version=player.version + 1)
        if player.version:
            result = self._db.execute(update(profiles).where(
                profiles.c.game_key == self._game, profiles.c.account_id == player.account,
                profiles.c.version == player.version,
            ).values(**values))
            if result.rowcount != 1:
                raise GameRuleError("进度已经更新，请重试。")
        else:
            self._db.execute(insert(profiles).values(game_key=self._game, account_id=player.account, **values))
        self.changed.add(player.account)
        player.version += 1
