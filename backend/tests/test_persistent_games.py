import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from backend.app.accounts import AccountStore
from backend.app.arcade import persistent
from backend.app.arcade.persistent import PersistentHub, Presence, Request, transact
from backend.app.games.base import GameRuleError


class World:
    key = "plugin-persistent-test"
    max_players = 2

    def command(self, ctx, action, payload):
        if action == "create":
            ctx.create("测试")
            ctx.me.data["points"] = 1
        elif action == "abort":
            ctx.rotate()
            ctx.me.data["points"] += 1
            ctx.save(ctx.me)
            raise GameRuleError("rejected")
        elif action == "join":
            ctx.join(payload["code"], payload["id"])
        ctx.save(ctx.me)

    def snapshot(self, ctx):
        return {"me": ctx.me.data, "name": ctx.me.name, "spaces": ctx.spaces}


@pytest.fixture
def storage(tmp_path, monkeypatch):
    store = AccountStore(tmp_path / "durable.sqlite3")
    monkeypatch.setattr(persistent, "account_store", lambda: store)
    yield store
    store.dispose()


def test_session_rotation_and_atomic_space_updates(storage):
    user, token = storage.register("tester_one", "secret123", "一号")
    fingerprint = storage.session_fingerprint(token)

    def apply(action, **params):
        return transact(World(), user.id, fingerprint,
                        Request(game_key=World.key, action=action, **params), {user.id})[0]

    assert apply("open")["version"] == 0
    state = apply("create", version=0)
    space = state["space"]
    original = state["snapshot"]["spaces"][space]
    assert original["members"] == [user.id] and len(original["code"]) == 6
    assert apply("create", version=0)["errorCode"] == "STALE"
    assert apply("create", space="stale", version=1)["errorCode"] == "STALE"
    with pytest.raises(GameRuleError, match="rejected"):
        apply("abort", space=space, version=1)
    assert apply("sync")["snapshot"] == state["snapshot"]
    storage.rename_player(user.id, "新昵称")
    assert apply("sync")["snapshot"]["name"] == "新昵称"
    other, fresh = storage.register("tester_two", "secret123", "二号")
    member, _ = transact(
        World(), other.id, storage.session_fingerprint(fresh),
        Request(game_key=World.key, action="join", version=0, payload={"id": space, "code": original["code"]}),
        {other.id},
    )
    assert "code" not in member["snapshot"]["spaces"][space]
    assert len(apply("sync")["snapshot"]["spaces"][space]["members"]) == 2
    hub = PersistentHub()
    hub.engines = {World.key: World()}
    hub.check_saves()
    with storage.engine.begin() as db:
        with pytest.raises(RuntimeError, match="membership"):
            persistent.check_memberships(db, World.key, 1)
        db.exec_driver_sql("UPDATE persistent_profiles SET active_space = 'not-a-member'")
    with pytest.raises(RuntimeError, match="membership"):
        hub.check_saves()
    storage.login("tester_one", "secret123")
    for action in ("open", "join", "sync", "create"):
        with pytest.raises(GameRuleError, match="已失效"):
            apply(action)


async def test_close_invalidates_only_the_last_connection_and_same_space():
    hub = PersistentHub()
    key = World.key
    connections = hub.connections
    connections["old"] = connections["current"] = Presence(key, "a", "one")
    connections["peer"] = Presence(key, "b", "one")
    connections["other"] = Presence(key, "c", "two")
    sio = SimpleNamespace(emit=AsyncMock())
    await hub.close(sio, "old")
    await hub.close(sio, "old")
    sio.emit.assert_not_awaited()
    await hub.close(sio, "current")
    sio.emit.assert_awaited_once_with("persistent:refresh", {"game_key": key}, to="peer")


async def test_visitor_has_no_persistent_surface_and_closed_sessions_cannot_write():
    hub = PersistentHub()
    hub.engines[World.key] = World()
    hub.locks[World.key] = asyncio.Lock()
    sio = SimpleNamespace(get_session=AsyncMock(return_value={"is_guest": True, "account_id": "u"}))
    for action in ("open", "preview", "join", "create", "sync", "move", "give", "check"):
        reply = await hub.request(sio, "s", {"game_key": World.key, "action": action}, {"s": "u"})
        assert reply["errorCode"] == "REGISTERED_ONLY" and "snapshot" not in reply
    assert not hub.connections
    sio.get_session.return_value = {"account_id": "u", "account_session_hash": "old"}
    for action in ("sync", "move", "create", "give"):
        result = await hub.request(sio, "closed", {"game_key": World.key, "action": action}, {})
        assert not result["ok"] and "snapshot" not in result
