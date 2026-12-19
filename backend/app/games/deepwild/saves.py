"""Versioned server checkpoints shared by the two original expedition seats."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, delete, insert, or_, select, update
from sqlalchemy.engine import Engine, RowMapping
from sqlalchemy.exc import IntegrityError

from backend.app.database import deepwild_saves as saves


class SaveConflict(Exception):
    """The original pair no longer owns this exact, live checkpoint version."""


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _live(now: datetime):
    return and_(
        saves.c.packet.is_not(None),
        or_(saves.c.expires_at.is_(None), saves.c.expires_at > now),
    )


def _owned_by(account_id: str):
    return or_(saves.c.member_a == account_id, saves.c.member_b == account_id)


def _current(save_id: str, version: int, members: list[str], now: datetime):
    if len(members) != 2 or not all(members) or members[0] == members[1]:
        raise SaveConflict
    return and_(
        saves.c.id == save_id,
        saves.c.version == version,
        saves.c.member_a == members[0],
        saves.c.member_b == members[1],
        _live(now),
    )


def _summary(row: RowMapping) -> dict[str, Any]:
    return {
        "id": row["id"],
        "version": row["version"],
        "name": row["name"],
        "day": row["day"],
        "planet": row["planet"],
        "crew": row["crew"],
        "hard": row["hard"],
        "updatedAt": row["updated_at"].replace(tzinfo=timezone.utc).isoformat(),
    }


class DeepwildSaves:
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def write(
        self,
        *,
        save_id: str,
        version: int,
        members: list[str],
        names: list[str],
        name: str,
        packet: str,
        day: int,
        planet: str,
        crew: int,
        hard: bool,
    ) -> int:
        now = _now()
        current = _current(save_id, version, members, now)
        if not packet or len(names) != 2:
            raise ValueError("双人存档缺少据点快照或队员信息")
        guest = any(member.startswith("guest:") for member in members)
        values = {
            "version": version + 1,
            "name_a": names[0],
            "name_b": names[1],
            "name": name,
            "day": day,
            "planet": planet,
            "crew": crew,
            "hard": hard,
            "updated_at": now,
            "expires_at": now + timedelta(days=7) if guest else None,
            # Treat the server's gzip/base64 packet as opaque. Never deserialize
            # the simulation in the database layer or send it in list_for().
            "packet": packet.encode("ascii"),
        }
        try:
            with self.engine.begin() as conn:
                if version == 0:
                    conn.execute(
                        insert(saves).values(
                            id=save_id, member_a=members[0], member_b=members[1], **values
                        )
                    )
                    # Only collect abandoned guest saves, and only on new games.
                    conn.execute(delete(saves).where(saves.c.expires_at <= now))
                else:
                    result = conn.execute(update(saves).where(current).values(**values))
                    if result.rowcount != 1:
                        raise SaveConflict
        except IntegrityError as exc:
            # A duplicate initial write must never turn into an overwrite.
            raise SaveConflict from exc
        return version + 1

    def get(self, save_id: str, account_id: str) -> dict[str, Any] | None:
        with self.engine.connect() as conn:
            row = conn.execute(
                select(saves).where(saves.c.id == save_id, _owned_by(account_id), _live(_now()))
            ).mappings().one_or_none()
        if row is None:
            return None
        return {
            **_summary(row),
            "members": [row["member_a"], row["member_b"]],
            "names": [row["name_a"], row["name_b"]],
            "packet": row["packet"].decode("ascii"),
        }

    def list_for(self, account_id: str) -> list[dict[str, Any]]:
        query = (
            select(*(column for column in saves.c if column.name != "packet"))
            .where(_owned_by(account_id), _live(_now()))
            .order_by(saves.c.updated_at.desc(), saves.c.id.desc())
        )
        with self.engine.connect() as conn:
            return [
                {
                    **_summary(row),
                    "partner": row["name_b"] if row["member_a"] == account_id else row["name_a"],
                    "guest": row["expires_at"] is not None,
                }
                for row in conn.execute(query).mappings()
            ]

    def retire(self, save_id: str, version: int, members: list[str]) -> None:
        # A null packet tombstones a lost expedition. A late autosave, even
        # one still trying to create version 1, cannot resurrect this world.
        with self.engine.begin() as conn:
            result = conn.execute(
                update(saves)
                .where(_current(save_id, version, members, _now()), saves.c.hard.is_(True))
                .values(packet=None, version=version + 1)
            )
            if result.rowcount != 1:
                raise SaveConflict
