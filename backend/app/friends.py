"""Transactional, account-only social graph and private conversations."""

from __future__ import annotations

import secrets
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, case, func, insert, or_, select, update

from .accounts import AccountError, AccountStore, normalize_player_name, resolve_avatar_url
from .database import direct_messages as messages
from .database import friend_preferences as prefs
from .database import friendships as links
from .database import users

SEARCH_LIMIT = 10


class FriendError(ValueError):
    def __init__(self, message: str, status: int = 409):
        super().__init__(message)
        self.status = status


def now_utc():
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)


def stamp(value):
    return value.isoformat(timespec="milliseconds") + "Z"


def profile(row):
    return {
        "id": row["peer"],
        "name": row["player_name"],
        "avatarUrl": resolve_avatar_url(row["avatar_preset"], row["avatar_token"]),
    }


def nickname_key(name: str) -> str:
    try:
        return normalize_player_name(name)[1]
    except AccountError as exc:
        raise FriendError(str(exc), 400) from exc


def player_directory(actor: str):
    """Filter privacy and blocks in SQL before ranking or limiting results."""
    link = or_(
        and_(links.c.a == actor, links.c.b == users.c.id),
        and_(links.c.b == actor, links.c.a == users.c.id),
    )
    return (
        select(
            users.c.id.label("peer"),
            users.c.player_name,
            users.c.avatar_token,
            users.c.avatar_preset,
            links.c.state,
            links.c.requested_by,
        )
        .select_from(users.outerjoin(links, link).outerjoin(prefs, prefs.c.account_id == users.c.id))
        .where(
            users.c.id != actor,
            links.c.a_blocked.is_not(True),
            links.c.b_blocked.is_not(True),
            or_(prefs.c.allow_requests.is_not(False), links.c.state.in_(("friend", "pending"))),
        )
    )


def side(row, actor):
    return "a" if row["a"] == actor else "b"


def relation(row, actor):
    if not row:
        return "none"
    if row[side(row, actor) + "_blocked"]:
        return "blocked"
    if row["a_blocked"] or row["b_blocked"]:
        return "hidden"
    return relationship_state(row, actor)


def relationship_state(row, actor):
    if row["state"] == "pending":
        return "outgoing" if row["requested_by"] == actor else "incoming"
    return row["state"] or "none"


def pair(actor, peer):
    a, b = sorted([actor, peer])
    return and_(links.c.a == a, links.c.b == b)


def belongs(actor):
    return or_(links.c.a == actor, links.c.b == actor)


def options(row):
    return {
        "allowRequests": row is None or row["allow_requests"],
        "showOnline": row is None or row["show_online"],
        "allowInvites": row is None or row["allow_invites"],
    }


def invitation_identity(invitation):
    # A retry regenerates the deadline, but must refer to the same lobby and friendship.
    if invitation is None:
        return None
    return {key: value for key, value in invitation.items() if key != "expiresAt"}


def message_view(row, actor):
    invite = row["invitation"]
    return {
        "seq": row["seq"],
        "mine": row["sender"] == actor,
        "body": row["body"],
        "sentAt": stamp(row["sent_at"]),
        "expiresAt": invite["expiresAt"] if invite else None,
    }


def require_friend(row, actor, version):
    if relation(row, actor) != "friend" or row["version"] != version:
        raise FriendError("好友关系已变更，请刷新后重试", 403)


def charge(db, actor, action, maximum, seconds=60):
    """Fixed windows are persisted under the sender lock, including on restart."""
    at = int(datetime.now(UTC).timestamp())
    where = prefs.c.account_id == actor
    limits = db.scalar(select(prefs.c.limits).where(where))
    new = limits is None
    limits = dict(limits or {})
    since, count = limits.get(action, (at, 0))
    if at - since >= seconds:
        since, count = at, 0
    if count >= maximum:
        raise FriendError("操作过于频繁，请稍后再试", 429)
    limits[action] = [since, count + 1]
    if new:
        db.execute(insert(prefs).values(account_id=actor, limits=limits))
    else:
        db.execute(update(prefs).where(where).values(limits=limits))


class FriendStore:
    def __init__(self, store: AccountStore):
        self.engine = store.engine
        # Match case-folded nicknames literally, even on accent-insensitive MySQL.
        self.nickname_column = users.c.player_name_key
        if self.engine.dialect.name == "mysql":
            self.nickname_column = self.nickname_column.collate("utf8mb4_bin")

    @contextmanager
    def write(self, actor, peer=None):
        if actor == peer:
            raise FriendError("不能对自己进行此操作", 400)
        with self.engine.begin() as db:
            # InnoDB locks both users even before a pair exists. Always take
            # locks in the same order. SQLite has no SELECT FOR UPDATE.
            if db.dialect.name == "sqlite":
                db.exec_driver_sql("BEGIN IMMEDIATE")
            for account_id in sorted([actor, peer] if peer else [actor]):
                found = db.scalar(
                    select(users.c.id).where(users.c.id == account_id).with_for_update()
                )
                if found != account_id:
                    raise FriendError("玩家不可用", 404)
            yield db

    def lookup(self, actor, name):
        """Exact match for clients that expect a single person."""
        stmt = player_directory(actor).where(self.nickname_column == nickname_key(name))
        matches = self._directory_results(actor, stmt)
        return matches[0] if matches else None

    def search(self, actor, name):
        key = nickname_key(name)
        nickname = self.nickname_column
        position = func.instr(nickname, key)
        rank = case((nickname == key, 0), (position == 1, 1), else_=2)
        # The client filters existing friends immediately from its own list.
        stmt = (
            player_directory(actor)
            .where(position > 0, or_(links.c.state.is_(None), links.c.state != "friend"))
            .order_by(rank, func.char_length(nickname), nickname, users.c.id)
            .limit(SEARCH_LIMIT + 1)
        )
        people = self._directory_results(actor, stmt)
        return {"people": people[:SEARCH_LIMIT], "hasMore": len(people) > SEARCH_LIMIT}

    def _directory_results(self, actor, stmt):
        with self.write(actor) as db:
            charge(db, actor, "lookup", 24)
            return [
                {**profile(row), "state": relationship_state(row, actor)}
                for row in db.execute(stmt).mappings()
            ]

    def preferences(self, actor, changes):
        with self.write(actor) as db:
            charge(db, actor, "privacy", 30)
            db.execute(update(prefs).where(prefs.c.account_id == actor).values(**changes))
            if "allow_invites" not in changes and "show_online" not in changes:
                return []
            peer = case((links.c.a == actor, links.c.b), else_=links.c.a)
            return list(db.scalars(select(peer).where(belongs(actor), links.c.state == "friend")))

    def snapshot(self, actor):
        peer = case((links.c.a == actor, links.c.b), else_=links.c.a)
        last = messages.alias("last_message")
        stmt = (
            select(
                links,
                users.c.player_name,
                users.c.avatar_preset,
                users.c.avatar_token,
                peer.label("peer"),
                prefs.c.show_online,
                prefs.c.allow_invites,
                last.c.body,
            )
            .select_from(
                links.join(users, users.c.id == peer)
                .outerjoin(prefs, prefs.c.account_id == peer)
                .outerjoin(last, and_(last.c.thread == links.c.id, last.c.seq == links.c.last_seq))
            )
            .where(
                or_(
                    and_(belongs(actor), links.c.state.in_(("pending", "friend"))),
                    and_(links.c.a == actor, links.c.a_blocked.is_(True)),
                    and_(links.c.b == actor, links.c.b_blocked.is_(True)),
                )
            )
            .order_by(links.c.updated_at.desc(), links.c.id)
        )
        with self.engine.connect() as db:
            settings = options(
                db.execute(select(prefs).where(prefs.c.account_id == actor)).mappings().first()
            )
            people = []
            for row in db.execute(stmt).mappings():
                state = relation(row, actor)
                person = {
                    **profile(row),
                    "state": state,
                    "version": row["version"],
                    "updatedAt": stamp(row["updated_at"]),
                }
                if state == "friend":
                    person.update(
                        online=False if row["show_online"] is not False else None,
                        canInvite=row["allow_invites"] is not False,
                        unread=row[side(row, actor) + "_unread"],
                        lastSeq=row["last_seq"],
                        preview=(row["body"] or "")[:80],
                    )
                people.append(person)
            return {"people": people, "settings": settings}

    def change(self, actor, peer, action, version=None):
        with self.write(actor, peer) as db:
            row = db.execute(select(links).where(pair(actor, peer))).mappings().first()
            state = relation(row, actor)
            at = now_utc()
            a, b = sorted([actor, peer])
            me = "a" if actor == a else "b"
            values = {"updated_at": at, "version": secrets.token_hex(16)}
            if action not in ("request", "block") and (not row or version != row["version"]):
                raise FriendError("这条记录已经变化，请刷新后重试")
            if action == "request":
                if state == "outgoing":
                    return False
                if state == "incoming":
                    raise FriendError("对方已发来申请，请在申请列表中处理")
                if (
                    state != "none"
                    or db.scalar(select(prefs.c.allow_requests).where(prefs.c.account_id == peer))
                    is False
                ):
                    raise FriendError("暂时无法添加该玩家")
                if (
                    row
                    and row["retry_after"]
                    and row["retry_after"] > at
                    and row["requested_by"] == actor
                ):
                    raise FriendError("请勿重复申请，稍后再试", 429)
                for uid in (actor, peer):
                    if self._count(db, uid, "pending") >= 50:
                        raise FriendError("待处理申请已达上限")
                    if self._count(db, uid, "friend") >= 200:
                        raise FriendError("好友数量已达上限")
                charge(db, actor, "request", 20, 3600)
                values.update(state="pending", requested_by=actor, retry_after=None)
            elif action == "accept" and state == "incoming":
                if any(self._count(db, uid, "friend") >= 200 for uid in (actor, peer)):
                    raise FriendError("好友数量已达上限")
                values.update(state="friend", requested_by=None)
            elif (action, state) in (
                ("decline", "incoming"),
                ("cancel", "outgoing"),
                ("remove", "friend"),
            ):
                delay = 86400 if action == "decline" else 60
                values.update(state="none", retry_after=at + timedelta(seconds=delay))
                if action == "remove":
                    values.update(
                        a_read=row["last_seq"],
                        b_read=row["last_seq"],
                        a_unread=0,
                        b_unread=0,
                        requested_by=peer,
                    )
            elif action == "block":
                if state == "blocked":
                    return False
                if version and (not row or version != row["version"]):
                    raise FriendError("好友关系已变更")
                charge(db, actor, "block", 30, 3600)
                count = db.scalar(
                    select(func.count())
                    .select_from(links)
                    .where(
                        or_(
                            and_(links.c.a == actor, links.c.a_blocked.is_(True)),
                            and_(links.c.b == actor, links.c.b_blocked.is_(True)),
                        )
                    )
                )
                if count >= 300:
                    raise FriendError("黑名单已满")
                values[me + "_blocked"] = True
                last = row["last_seq"] if row else 0
                values.update(
                    state="none",
                    requested_by=None,
                    a_read=last,
                    b_read=last,
                    a_unread=0,
                    b_unread=0,
                    retry_after=None,
                )
            elif action == "unblock" and state == "blocked":
                values[me + "_blocked"] = False
            else:
                raise FriendError("当前状态不支持此操作")
            if row:
                db.execute(update(links).where(links.c.id == row["id"]).values(**values))
            else:
                db.execute(insert(links).values(id=secrets.token_hex(16), a=a, b=b, **values))
            return True

    @staticmethod
    def _count(db, account, state):
        return db.scalar(
            select(func.count()).select_from(links).where(belongs(account), links.c.state == state)
        )

    @staticmethod
    def _thread(db, actor, peer, version):
        row = db.execute(select(links).where(pair(actor, peer))).mappings().first()
        require_friend(row, actor, version)
        return row

    def conversation(self, actor, peer, version, before=None, after=None):
        with self.engine.connect() as db:
            row = self._thread(db, actor, peer, version)
            stmt = select(messages).where(messages.c.thread == row["id"])
            if before is not None:
                stmt = stmt.where(messages.c.seq < before)
            if after is not None:
                stmt = stmt.where(messages.c.seq > after).order_by(messages.c.seq)
            else:
                stmt = stmt.order_by(messages.c.seq.desc())
            page = db.execute(stmt.limit(41)).mappings().all()
            results = [message_view(m, actor) for m in page[:40]]
            if after is None:
                results.reverse()
            return {"items": results, "more": len(page) > 40}

    def read(self, actor, peer, version, seq):
        with self.write(actor, peer) as db:
            row = self._thread(db, actor, peer, version)
            col = side(row, actor) + "_read"
            if seq > row["last_seq"]:
                raise FriendError("消息不存在", 400)
            if seq <= row[col]:
                return False
            # Overview reads should not scan the message history. The common case
            # advances to the end. Count only the remaining tail on a partial read.
            remaining = 0
            if seq < row["last_seq"]:
                remaining = db.scalar(
                    select(func.count())
                    .select_from(messages)
                    .where(
                        messages.c.thread == row["id"],
                        messages.c.seq > seq,
                        messages.c.sender == peer,
                    )
                )
            db.execute(
                update(links)
                .where(links.c.id == row["id"])
                .values({col: seq, side(row, actor) + "_unread": remaining})
            )
            return True

    def send(self, actor, peer, version, client_id, text, invitation=None):
        body = text.strip()
        if not body or len(body) > 500 or any(ord(c) < 32 and c != "\n" for c in body):
            raise FriendError("消息需为 1 到 500 个字符", 400)
        with self.write(actor, peer) as db:
            link = self._thread(db, actor, peer, version)
            prior = (
                db.execute(
                    select(messages).where(
                        messages.c.thread == link["id"],
                        messages.c.sender == actor,
                        messages.c.client_id == client_id,
                    )
                )
                .mappings()
                .first()
            )
            if prior:
                same_target = invitation_identity(prior["invitation"]) == invitation_identity(invitation)
                if prior["body"] != body or not same_target:
                    raise FriendError("这条消息已处理，请勿重复使用发送编号")
                return message_view(prior, actor), False
            if invitation:
                if (
                    db.scalar(select(prefs.c.allow_invites).where(prefs.c.account_id == peer))
                    is False
                ):
                    raise FriendError("对方已关闭房间邀请", 403)
                charge(db, actor, "invite", 6)
            else:
                charge(db, actor, "message", 60)
            seq = link["last_seq"] + 1
            at = now_utc()
            item = {
                "thread": link["id"],
                "seq": seq,
                "sender": actor,
                "client_id": client_id,
                "body": body,
                "invitation": invitation,
                "sent_at": at,
            }
            db.execute(insert(messages).values(**item))
            unread = side(link, peer) + "_unread"
            db.execute(
                update(links)
                .where(links.c.id == link["id"])
                .values(
                    {
                        "last_seq": seq,
                        "updated_at": at,
                        unread: link[unread] + 1,
                    }
                )
            )
            return message_view(item, actor), True

    def invitation(self, actor, peer, version, seq):
        with self.engine.connect() as db:
            link = self._thread(db, actor, peer, version)
            invite = db.scalar(
                select(messages.c.invitation).where(
                    messages.c.thread == link["id"],
                    messages.c.seq == seq,
                    messages.c.sender == peer,
                )
            )
            if (
                not invite
                or invite["version"] != version
                or stamp(now_utc()) >= invite["expiresAt"]
            ):
                raise FriendError("邀请已失效，请让好友重新邀请")
            return invite
