from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.app.access import access_token
from backend.app.accounts import AccountStore
from backend.app.arcade.realtime import arcade_realtime
from backend.app.arcade.rooms import ArcadeRoomManager
from backend.app.friends import SEARCH_LIMIT, FriendError, FriendStore, now_utc, stamp
from backend.app.guests import issue_guest_session
from backend.app.main import api


@pytest.fixture
def group(tmp_path):
    accounts = AccountStore(tmp_path / "friends.sqlite3")
    players = [
        accounts.register(f"login{i}", "secret123", name)[0].id
        for i, name in enumerate(["青山", "白云", "风"])
    ]
    return FriendStore(accounts), *players


def person(store, actor, peer):
    return next(p for p in store.snapshot(actor)["people"] if p["id"] == peer)


def connect(store, a, b):
    store.change(a, b, "request")
    store.change(b, a, "accept", person(store, b, a)["version"])
    return person(store, a, b)["version"]


def test_search_ranks_literal_nickname_matches_without_exposing_login_data(tmp_path):
    accounts = AccountStore(tmp_path / "search.sqlite3")
    store = FriendStore(accounts)
    names = ["云中人", "小白云", "白云山", "白云", "Xß队", "小%号", "小_号", "Hi Moon"]
    actor = accounts.register("searcher", "secret123", names[0])[0].id
    for i, name in enumerate(names[1:]):
        accounts.register(f"login{i}", "secret123", name)

    def matches(query):
        people = store.search(actor, query)["people"]
        assert all(set(p) == {"id", "name", "avatarUrl", "state"} for p in people)
        return [p["name"] for p in people]

    assert matches(" 白云 ") == ["白云", "白云山", "小白云"]
    assert matches("云") == ["白云", "小白云", "白云山"]
    assert matches("SS") == ["Xß队"]
    assert matches("i   mO") == ["Hi Moon"]
    assert matches("%") == ["小%号"]
    assert matches("_") == ["小_号"]
    assert matches("login") == []
    assert matches("云中人") == []
    with pytest.raises(FriendError) as empty:
        store.search(actor, "  ")
    assert empty.value.status == 400


def test_search_excludes_private_and_blocked_players_before_limiting(tmp_path):
    accounts = AccountStore(tmp_path / "search.sqlite3")
    store = FriendStore(accounts)
    actor, private, blocked, blocker, friend, *others = [
        accounts.register(f"player{i}", "secret123", f"云{i:02}")[0].id
        for i in range(SEARCH_LIMIT + 6)
    ]
    store.preferences(private, {"allow_requests": False})
    store.change(actor, blocked, "block")
    store.change(blocker, actor, "block")
    connect(store, actor, friend)
    store.change(others[0], actor, "request")
    store.change(actor, others[1], "request")

    result = store.search(actor, "云")
    assert result["hasMore"] is True
    assert [p["id"] for p in result["people"]] == others[:SEARCH_LIMIT]
    assert [p["state"] for p in result["people"][:3]] == ["incoming", "outgoing", "none"]
    assert store.lookup(actor, "云02") is None
    assert store.lookup(actor, "云03") is None
    assert store.lookup(actor, "云04")["state"] == "friend"
    store.preferences(others[-1], {"allow_requests": False})
    assert store.search(actor, "云")["hasMore"] is False


def test_relationship_approval_permissions_removal_and_replay(group):
    store, a, b, c = group
    assert store.lookup(a, "login1") is None
    assert store.lookup(a, "白") is None
    assert store.lookup(a, "白云")["id"] == b
    assert store.lookup(a, "青山") is None
    with pytest.raises(FriendError):
        store.change(a, a, "request")
    assert store.change(a, b, "request")
    assert not store.change(a, b, "request")
    assert person(store, a, b)["state"] == "outgoing"
    incoming = person(store, b, a)
    assert incoming["state"] == "incoming"
    assert "online" not in incoming and "username" not in incoming
    old = incoming["version"]
    for actor, peer in [(a, b), (c, b), (c, a)]:
        with pytest.raises(FriendError):
            store.change(actor, peer, "accept", old)
        with pytest.raises(FriendError):
            store.send(actor, peer, old, uuid4().hex, "no")
    store.change(b, a, "accept", old)
    version = person(store, a, b)["version"]
    assert person(store, b, a)["state"] == "friend"
    with pytest.raises(FriendError):
        store.change(a, b, "remove", old)
    store.change(a, b, "remove", version)
    assert not store.snapshot(b)["people"]
    with pytest.raises(FriendError):
        store.conversation(a, b, version)


@pytest.mark.parametrize("action", ["cancel", "decline"])
def test_request_cooldown_and_stale_decisions(group, action):
    store, a, b, _ = group
    store.change(a, b, "request")
    version = person(store, b, a)["version"]
    store.change(*(a, b) if action == "cancel" else (b, a), action, version)
    with pytest.raises(FriendError) as error:
        store.change(a, b, "request")
    assert error.value.status == 429
    store.change(b, a, "request")
    with pytest.raises(FriendError):
        store.change(a, b, "accept", version)


def test_privacy_blocking_and_no_leakage(group):
    store, a, b, c = group
    store.preferences(b, {"allow_requests": False})
    assert store.lookup(a, "白云") is None
    with pytest.raises(FriendError):
        store.change(a, b, "request")
    version = connect(store, b, a)
    store.preferences(b, {"show_online": False, "allow_invites": False})
    assert person(store, a, b)["online"] is None
    with pytest.raises(FriendError):
        store.send(a, b, version, uuid4().hex, "game", {"test": True})
    store.send(b, a, version, uuid4().hex, "私密")
    with pytest.raises(FriendError):
        store.conversation(c, a, version)
    store.change(b, a, "block", version)
    assert not store.snapshot(a)["people"]
    assert "preview" not in person(store, b, a)
    assert store.lookup(a, "白云") is None
    for op in (
        lambda: store.send(a, b, version, uuid4().hex, "no"),
        lambda: store.conversation(b, a, version),
        lambda: store.read(a, b, version, 1),
    ):
        with pytest.raises(FriendError):
            op()
    store.change(a, b, "block")
    store.change(b, a, "unblock", person(store, b, a)["version"])
    assert person(store, a, b)["state"] == "blocked"
    assert not store.snapshot(b)["people"]
    store.change(a, b, "unblock", person(store, a, b)["version"])
    assert not store.snapshot(a)["people"]


def test_retries_paging_and_unread_survive_reopen(group):
    store, a, b, _ = group
    version = connect(store, a, b)
    msg_id = uuid4().hex
    for bad in (" ", "a" * 501, "\0"):
        with pytest.raises(FriendError):
            store.send(a, b, version, msg_id, bad)
    first, created = store.send(a, b, version, msg_id, "你好")
    assert created
    assert store.send(a, b, version, msg_id, "你好") == (first, False)
    with pytest.raises(FriendError):
        store.send(a, b, version, msg_id, "其他内容")
    for i in range(42):
        store.send(a, b, version, uuid4().hex, f"第 {i} 条")
    store.send(b, a, version, uuid4().hex, "见到了")
    reopened = AccountStore(store.engine.url.render_as_string(hide_password=False))
    reopened.initialize()
    store = FriendStore(reopened)
    page = store.conversation(b, a, version)
    assert page["more"] and len(page["items"]) == 40
    assert page["items"][-1]["mine"]
    assert store.conversation(b, a, version, before=5)["items"][0]["seq"] == 1
    assert store.conversation(b, a, version, after=42)["items"][0]["seq"] == 43
    assert person(store, b, a)["unread"] == 43
    assert store.read(b, a, version, 41)
    assert not store.read(b, a, version, 1)
    assert person(store, b, a)["unread"] == 2
    assert person(store, a, b)["unread"] == 1
    with pytest.raises(FriendError):
        store.read(b, a, version, 100)
    store.read(b, a, version, 44)
    assert person(store, b, a)["unread"] == 0


def test_racing_requests_and_sends_are_serialized(group):
    store, a, b, _ = group

    def request(pair):
        try:
            return store.change(*pair, "request")
        except FriendError:
            return False

    with ThreadPoolExecutor(6) as pool:
        assert sum(pool.map(request, [(a, b), (b, a)] * 3)) == 1
        invite = person(store, a, b)
        if invite["state"] == "outgoing":
            a, b = b, a
        store.change(a, b, "accept", invite["version"])
        version = person(store, a, b)["version"]
        key = uuid4().hex

        def send(i):
            return store.send(a, b, version, key if i % 2 else uuid4().hex, "test")[1]

        assert sum(pool.map(send, range(20))) == 11
        seqs = [m["seq"] for m in store.conversation(b, a, version)["items"]]
        assert seqs == list(range(1, 12))
        assert person(store, b, a)["unread"] == 11
        assert person(store, a, b)["unread"] == 0


def test_expired_invites_and_limits(group):
    store, a, b, _ = group
    version = connect(store, a, b)
    store.send(
        a,
        b,
        version,
        uuid4().hex,
        "邀请",
        {
            "expiresAt": stamp(now_utc() - timedelta(seconds=1)),
            "version": version,
        },
    )
    with pytest.raises(FriendError):
        store.invitation(b, a, version, 1)
    assert store.search(a, "无") == {"people": [], "hasMore": False}
    for _ in range(23):
        assert store.lookup(a, "无此人") is None
    with pytest.raises(FriendError) as caught:
        store.search(a, "白")
    assert caught.value.status == 429


def test_http_auth_and_room_invitations(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "test.sqlite3"))
    monkeypatch.setenv("LOG_DIR", str(tmp_path / "logs"))
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.setattr(arcade_realtime, "rooms", ArcadeRoomManager(arcade_realtime.rooms.engines))
    entry = {"X-Game-Hall-Access": access_token()}

    def header(token):
        return {**entry, "Authorization": "Bearer " + token}

    with TestClient(api) as client:

        def signup(name):
            res = client.post(
                "/api/auth/register",
                headers=entry,
                json={"username": name, "password": "secret123", "player_name": name},
            ).json()
            return res["account"]["id"], header(res["token"])

        a, ha = signup("playerA")
        b, hb = signup("playerB")
        _, guest_token = issue_guest_session("游客")
        for h in ({}, entry, header(guest_token)):
            assert client.get("/api/friends", headers=h).status_code == 401
            assert client.post("/api/friends/search", headers=h, json={"name": "p"}).status_code == 401

        def post(h, path, **data):
            return client.post("/api/friends/" + path, headers=h, json=data)

        def contacts(h):
            res = client.get("/api/friends", headers=h)
            assert "no-store" in res.headers["cache-control"]
            return res.json()["people"]

        assert post(ha, "lookup", name="playerB").json()["person"]["id"] == b
        res = post(ha, "search", name="LAY")
        assert res.is_success and "no-store" in res.headers["cache-control"]
        assert [p["id"] for p in res.json()["people"]] == [b]
        assert post(ha, "search", name="x" * 13).status_code == 422
        assert post(ha, "search", name=" ").status_code == 400
        assert post(ha, "relationship", action="request", peer=b).is_success
        request = contacts(hb)[0]
        assert post(
            hb, "relationship", action="accept", peer=a, version=request["version"]
        ).is_success
        ver = contacts(ha)[0]["version"]
        assert (
            post(
                ha, "send", peer=b, version=ver, invite=True, clientId=uuid4().hex, roomCode="FAKE"
            ).status_code
            == 422
        )
        assert (
            post(ha, "send", peer=b, version=ver, invite=True, clientId=uuid4().hex).status_code
            == 409
        )
        room, host, _ = arcade_realtime.rooms.create_room("gomoku", "playerA", a)
        payload = dict(peer=b, version=ver, invite=True, clientId=uuid4().hex)
        assert arcade_realtime._membership_summary(a)["canInviteFriends"]
        assert post(ha, "send", **payload).is_success
        invite = {"peer": a, "version": ver, "seq": 1}
        assert post(hb, "invitation", **invite).json()["roomCode"] == room.code
        assert post(ha, "invitation", peer=b, version=ver, seq=1).status_code == 409
        host.connected = False
        assert not arcade_realtime._membership_summary(a)["canInviteFriends"]
        assert post(ha, "send", **payload).status_code == 409
        host.connected = True
        old_lobby = room.lobby_id
        room.lobby_id = uuid4().hex
        assert post(hb, "invitation", **invite).status_code == 409
        assert post(ha, "send", **payload).status_code == 409
        payload["clientId"] = uuid4().hex
        assert post(ha, "send", **payload, lobbyId=old_lobby).status_code == 409
        assert post(ha, "send", **payload, lobbyId=room.lobby_id).is_success
        arcade_realtime.rooms.join_room(room.code, "gomoku", "playerC", uuid4().hex)
        assert not arcade_realtime._membership_summary(a)["canInviteFriends"]
        assert post(ha, "send", **payload).status_code == 409
        room.phase = "started"
        assert post(hb, "invitation", **invite).status_code == 409


def test_invitation_retry_keeps_original_expiry_and_rejects_a_different_target(group):
    store, a, b, _ = group
    version = connect(store, a, b)
    args = (a, b, version, uuid4().hex, "邀请")
    invite = dict(version=version, lobby="first", expiresAt=stamp(now_utc() + timedelta(minutes=5)))
    first, created = store.send(*args, invite)
    assert created
    later = {**invite, "expiresAt": stamp(now_utc() + timedelta(minutes=6))}
    assert store.send(*args, later) == (first, False)
    with pytest.raises(FriendError):
        store.send(*args, {**later, "lobby": "second"})


def test_read_cursors_and_invitations_do_not_cross_friendship_versions(group):
    store, a, b, _ = group
    version = connect(store, a, b)
    assert store.preferences(b, {"show_online": False}) == [a]
    store.send(
        a,
        b,
        version,
        uuid4().hex,
        "邀请",
        {
            "expiresAt": stamp(now_utc() + timedelta(minutes=5)),
            "version": version,
        },
    )
    assert store.invitation(b, a, version, 1)
    store.change(a, b, "remove", version)
    new_version = connect(store, a, b)
    assert person(store, b, a)["unread"] == 0
    with pytest.raises(FriendError):
        store.invitation(b, a, new_version, 1)
    store.send(b, a, new_version, uuid4().hex, "再次见面")
    with pytest.raises(FriendError):
        store.read(a, b, version, 2)
    assert person(store, a, b)["unread"] == 1
    store.change(b, a, "block", new_version)
    store.change(b, a, "unblock", person(store, b, a)["version"])
    new_version = connect(store, b, a)
    assert person(store, a, b)["unread"] == 0
    assert len(store.conversation(a, b, new_version)["items"]) == 2
