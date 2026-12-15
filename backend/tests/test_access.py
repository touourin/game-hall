from collections import defaultdict
from io import BytesIO
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from PIL import Image

from backend.app.access import access_token, verify_access_token
from backend.app.accounts import account_store
from backend.app.arcade.realtime import arcade_realtime
from backend.app.arcade.rooms import ArcadeRoomManager
from backend.app.games.registry import build_engine_registry
from backend.app.main import api, game_hall_access_header
from backend.app.realtime import connect, sio


def test_internal_transport_token_is_verified_server_side() -> None:
    assert verify_access_token(access_token()) is True
    assert verify_access_token("wrong-token") is False
    assert verify_access_token(None) is False


def test_environment_configures_internal_signing_secret(monkeypatch) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "configured-secret")
    configured_token = access_token()
    assert verify_access_token(configured_token) is True
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "replacement-secret")
    assert verify_access_token(configured_token) is False


def test_legacy_avalon_access_header_is_still_accepted() -> None:
    assert game_hall_access_header(None, "legacy-token") == "legacy-token"
    assert game_hall_access_header("new-token", "legacy-token") == "new-token"


def test_access_session_is_created_without_password(monkeypatch, tmp_path) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "test-secret")
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "access.sqlite3"))
    monkeypatch.setenv("LOG_DIR", str(tmp_path / "logs"))

    with TestClient(api) as client:
        accepted = client.post("/api/access/session")
        token = accepted.json()["token"]
        unauthorized = client.get("/api/access/status")
        authorized = client.get(
            "/api/access/status",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert accepted.status_code == 200
    assert unauthorized.status_code == 401
    assert authorized.status_code == 200
    assert len(accepted.headers["X-Request-ID"]) == 16
    application_log = (tmp_path / "logs" / "app.log").read_text(
        encoding="utf-8"
    )
    assert '"event": "http.completed"' in application_log
    assert '"path": "/api/access/session"' in application_log
    assert '"password"' not in application_log


def test_account_registration_login_and_session(monkeypatch, tmp_path) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "test-secret")
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "accounts.sqlite3"))
    access_header = {"X-Game-Hall-Access": access_token()}

    with TestClient(api) as client:
        registered = client.post(
            "/api/auth/register",
            headers=access_header,
            json={
                "username": "round_player",
                "password": "secret123",
                "player_name": "圆桌玩家",
            },
        )
        duplicate = client.post(
            "/api/auth/register",
            headers=access_header,
            json={
                "username": "ROUND_PLAYER",
                "password": "secret123",
                "player_name": "另一玩家",
            },
        )
        token = registered.json()["token"]
        profile = client.get(
            "/api/auth/me",
            headers={
                **access_header,
                "Authorization": f"Bearer {token}",
            },
        )
        renamed = client.patch(
            "/api/auth/me",
            headers={
                **access_header,
                "Authorization": f"Bearer {token}",
            },
            json={"player_name": "新游戏昵称"},
        )
        bad_login = client.post(
            "/api/auth/login",
            headers=access_header,
            json={"username": "round_player", "password": "wrong12"},
        )
        login = client.post(
            "/api/auth/login",
            headers=access_header,
            json={"username": "round_player", "password": "secret123"},
        )
        replaced_profile = client.get(
            "/api/auth/me",
            headers={
                **access_header,
                "Authorization": f"Bearer {token}",
            },
        )
        current_profile = client.get(
            "/api/auth/me",
            headers={
                **access_header,
                "Authorization": f"Bearer {login.json()['token']}",
            },
        )

    assert registered.status_code == 200
    assert registered.json()["account"]["username"] == "round_player"
    assert registered.json()["account"]["playerName"] == "圆桌玩家"
    assert duplicate.status_code == 400
    assert profile.status_code == 200
    assert renamed.status_code == 200
    assert renamed.json()["account"]["username"] == "round_player"
    assert renamed.json()["account"]["playerName"] == "新游戏昵称"
    assert bad_login.status_code == 401
    assert login.status_code == 200
    assert replaced_profile.status_code == 401
    assert current_profile.status_code == 200


def test_legacy_username_can_be_migrated_once_through_api(
    monkeypatch,
    tmp_path,
) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "test-secret")
    monkeypatch.setenv(
        "GAME_HALL_DB_PATH",
        str(tmp_path / "legacy-username.sqlite3"),
    )
    store = account_store()
    with monkeypatch.context() as legacy_registration:
        legacy_registration.setattr(
            type(store),
            "_validate_registration_username",
            staticmethod(lambda username: None),
        )
        account, token = store.register("旧账号", "secret123", "老玩家")
    headers = {
        "X-Game-Hall-Access": access_token(),
        "Authorization": f"Bearer {token}",
    }

    with TestClient(api) as client:
        profile = client.get("/api/auth/me", headers=headers)
        migrated = client.patch(
            "/api/auth/me/username",
            headers=headers,
            json={"username": "new.player_01"},
        )
        repeated = client.patch(
            "/api/auth/me/username",
            headers=headers,
            json={"username": "another_name"},
        )

    assert profile.status_code == 200
    assert profile.json()["account"]["usernameMigrationRequired"] is True
    assert migrated.status_code == 200
    assert migrated.json()["account"]["id"] == account.id
    assert migrated.json()["account"]["username"] == "new.player_01"
    assert migrated.json()["account"]["usernameMigrationRequired"] is False
    assert repeated.status_code == 400
    assert repeated.json()["detail"] == "当前账号名已经符合规则，不能再次修改"


def test_avalon_role_skin_progress_endpoint_requires_account_session(
    monkeypatch,
    tmp_path,
) -> None:
    monkeypatch.setenv(
        "GAME_HALL_DB_PATH",
        str(tmp_path / "role-skin-progress.sqlite3"),
    )
    access_header = {"X-Game-Hall-Access": access_token()}

    with TestClient(api) as client:
        registered = client.post(
            "/api/auth/register",
            headers=access_header,
            json={
                "username": "skin_progress",
                "password": "secret123",
                "player_name": "皮肤进度玩家",
            },
        )
        token = registered.json()["token"]
        unauthorized = client.get(
            "/api/games/avalon/role-skins/me",
            headers=access_header,
        )
        progress = client.get(
            "/api/games/avalon/role-skins/me",
            headers={
                **access_header,
                "Authorization": f"Bearer {token}",
            },
        )

    assert unauthorized.status_code == 401
    assert progress.status_code == 200
    payload = progress.json()["progress"]
    assert payload["rankedOnly"] is True
    assert payload["upgradeWinsRequired"] == 2
    assert payload["ultimateWinsRequired"] == 5
    assert set(payload["roles"]) == {
        "merlin",
        "percival",
        "loyal_servant",
        "assassin",
        "morgana",
        "mordred",
        "oberon",
        "minion",
    }


def test_login_still_returns_new_token_when_old_socket_notice_fails(
    monkeypatch,
    tmp_path,
) -> None:
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "notice.sqlite3"))
    account_store().register("notice_user", "secret123", "通知玩家")
    failed_notice = AsyncMock(side_effect=RuntimeError("socket unavailable"))
    monkeypatch.setattr(
        "backend.app.main.replace_account_session_connections",
        failed_notice,
    )

    with TestClient(api) as client:
        response = client.post(
            "/api/auth/login",
            headers={"X-Game-Hall-Access": access_token()},
            json={"username": "notice_user", "password": "secret123"},
        )

    assert response.status_code == 200
    assert response.json()["token"]
    failed_notice.assert_awaited_once()


def test_account_avatar_endpoints_normalize_serve_and_log_safely(
    monkeypatch,
    tmp_path,
) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "test-secret")
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "avatars.sqlite3"))
    monkeypatch.setenv("LOG_DIR", str(tmp_path / "logs"))
    access_header = {"X-Game-Hall-Access": access_token()}
    source = BytesIO()
    Image.new("RGB", (640, 400), "#d8ae5c").save(source, format="PNG")

    with TestClient(api) as client:
        registered = client.post(
            "/api/auth/register",
            headers=access_header,
            json={
                "username": "avatar_player",
                "password": "secret123",
                "player_name": "头像玩家",
            },
        )
        token = registered.json()["token"]
        authenticated = {
            **access_header,
            "Authorization": f"Bearer {token}",
        }
        selected = client.patch(
            "/api/auth/me/avatar",
            headers=authenticated,
            json={"preset": "crimson-kitsune"},
        )
        uploaded = client.put(
            "/api/auth/me/avatar",
            headers={**authenticated, "Content-Type": "image/png"},
            content=source.getvalue(),
        )
        avatar_url = uploaded.json()["account"]["avatarUrl"]
        served = client.get(avatar_url)
        rejected = client.put(
            "/api/auth/me/avatar",
            headers={**authenticated, "Content-Type": "image/png"},
            content=b"not-an-image",
        )

    assert selected.status_code == 200
    assert selected.json()["account"]["avatarUrl"] == "/avatars/crimson-kitsune.webp"
    assert uploaded.status_code == 200
    assert uploaded.json()["account"]["avatarType"] == "custom"
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/webp"
    assert served.headers["cache-control"].endswith("immutable")
    with Image.open(BytesIO(served.content)) as avatar:
        assert avatar.format == "WEBP"
        assert avatar.size == (512, 512)
    assert rejected.status_code == 400

    application_log = (tmp_path / "logs" / "app.log").read_text(
        encoding="utf-8"
    )
    assert '"event": "account.avatar.preset_changed"' in application_log
    assert '"event": "account.avatar.uploaded"' in application_log
    assert '"event": "account.avatar.upload_rejected"' in application_log
    assert '"reason": "invalid_image"' in application_log
    assert '"path": "/api/avatars/:token"' in application_log
    assert avatar_url.removeprefix("/api/avatars/") not in application_log
    assert "not-an-image" not in application_log


async def test_socket_connection_requires_both_tokens(
    monkeypatch, tmp_path
) -> None:
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "test-secret")
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "socket.sqlite3"))
    _, account_token = account_store().register(
        "socket_player", "secret123", "连接玩家"
    )
    emit = AsyncMock()
    save_session = AsyncMock()
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "save_session", save_session)

    assert await connect("blocked", {}, None) is False
    emit.assert_not_awaited()
    assert await connect("no-account", {}, {"token": access_token()}) is False

    assert await connect(
        "allowed",
        {},
        {"token": access_token(), "accountToken": account_token},
    ) is None
    save_session.assert_awaited_once()
    saved = save_session.await_args.args[1]
    assert saved["account_session_hash"] == account_store().session_fingerprint(
        account_token
    )
    emit.assert_awaited_once()
    assert emit.await_args.args[0] == "arcade:lobby"


async def test_new_login_disconnects_existing_account_sockets(monkeypatch) -> None:
    emit = AsyncMock()
    disconnect_socket = AsyncMock()
    monkeypatch.setattr(
        arcade_realtime,
        "account_sids",
        defaultdict(set, {"account-1": {"old-phone", "old-computer"}}),
    )
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "disconnect", disconnect_socket)

    count = await arcade_realtime.replace_account_session("account-1")

    assert count == 2
    assert {call.kwargs["to"] for call in emit.await_args_list} == {
        "old-phone",
        "old-computer",
    }
    assert all(
        call.args[:2]
        == (
            "account:replaced",
            {"message": "账号已在其他设备登录，请重新登录"},
        )
        for call in emit.await_args_list
    )
    assert {call.args[0] for call in disconnect_socket.await_args_list} == {
        "old-phone",
        "old-computer",
    }


async def test_stale_socket_session_cannot_submit_arcade_events(
    monkeypatch,
    tmp_path,
) -> None:
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "stale.sqlite3"))
    store = account_store()
    account, old_token = store.register(
        "stale_socket", "secret123", "旧连接玩家"
    )
    store.login("stale_socket", "secret123")
    session = {
        "account_id": account.id,
        "account_session_hash": store.session_fingerprint(old_token),
        "player_name": account.player_name,
        "avatar_url": account.avatar_url,
        "is_guest": False,
    }
    emit = AsyncMock()
    disconnect_socket = AsyncMock()
    monkeypatch.setattr(sio, "get_session", AsyncMock(return_value=session))
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "disconnect", disconnect_socket)
    monkeypatch.setattr(
        arcade_realtime,
        "sid_accounts",
        {"stale-socket": account.id},
    )

    response = await sio.handlers["/"]["arcade:list"]("stale-socket", {})

    assert response == {
        "ok": False,
        "error": "账号登录状态已失效，请重新登录",
        "sessionReplaced": True,
    }
    emit.assert_awaited_once_with(
        "account:replaced",
        {"message": "账号登录状态已失效，请重新登录"},
        to="stale-socket",
    )
    disconnect_socket.assert_awaited_once_with("stale-socket")


async def test_leaving_avalon_through_arcade_preserves_account_identity(
    monkeypatch,
) -> None:
    manager = ArcadeRoomManager(build_engine_registry())
    room, player, _ = manager.create_room(
        "avalon", "亚瑟", "account-1"
    )
    session = {
        "account_id": "account-1",
        "arcade_room_code": room.code,
        "arcade_player_id": player.id,
    }
    get_session = AsyncMock(return_value=session)
    save_session = AsyncMock()
    emit = AsyncMock()
    leave_socket_room = AsyncMock()
    broadcast_lobby = AsyncMock()
    monkeypatch.setattr(arcade_realtime, "rooms", manager)
    monkeypatch.setattr(
        arcade_realtime,
        "active_sids",
        defaultdict(set, {(room.code, player.id): {"socket-1"}}),
    )
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "save_session", save_session)
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "leave_room", leave_socket_room)
    monkeypatch.setattr(arcade_realtime, "broadcast_lobby", broadcast_lobby)
    monkeypatch.setattr(arcade_realtime, "broadcast_room", AsyncMock())

    response = await arcade_realtime.leave_room(
        "socket-1", {"room_code": room.code, "player_id": player.id, "game_id": room.operation_id}
    )

    assert response == {"ok": True, "seatPreserved": False}
    save_session.assert_awaited_once_with(
        "socket-1",
        {"account_id": "account-1"},
    )
    emit.assert_awaited_once_with(
        "arcade:left",
        {
            "roomCode": room.code,
            "playerId": player.id,
            "membershipVersion": arcade_realtime.membership_states["account-1"]["membershipVersion"],
            "message": "你已退出房间",
            "silent": True,
        },
        to="socket-1",
    )


async def test_detaching_one_tab_keeps_another_tab_online(
    monkeypatch,
) -> None:
    manager = ArcadeRoomManager(build_engine_registry())
    room, player, _ = manager.create_room(
        "reaction", "反应玩家", "account-1"
    )
    manager.start(room, player.id)
    sessions = {
        sid: {
            "account_id": "account-1",
            "arcade_room_code": room.code,
            "arcade_player_id": player.id,
        }
        for sid in ("phone", "computer")
    }

    async def get_session(sid: str):
        return sessions[sid]

    monkeypatch.setattr(arcade_realtime, "rooms", manager)
    monkeypatch.setattr(
        arcade_realtime,
        "active_sids",
        defaultdict(set, {(room.code, player.id): {"phone", "computer"}}),
    )
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "save_session", AsyncMock())
    monkeypatch.setattr(sio, "leave_room", AsyncMock())
    monkeypatch.setattr(arcade_realtime, "broadcast_room", AsyncMock())
    monkeypatch.setattr(arcade_realtime, "broadcast_lobby", AsyncMock())

    response = await arcade_realtime.detach_room(
        "phone", {"room_code": room.code, "player_id": player.id, "game_id": room.operation_id}
    )

    assert response == {"ok": True, "seatPreserved": True}
    assert arcade_realtime.active_sids[(room.code, player.id)] == {"computer"}
    assert player.connected is True
    assert "arcade_room_code" not in sessions["phone"]
    assert sessions["computer"]["arcade_room_code"] == room.code


async def test_current_login_recovers_the_existing_account_seat(
    monkeypatch,
) -> None:
    manager = ArcadeRoomManager(build_engine_registry())
    room, player, _ = manager.create_room(
        "reaction", "反应玩家", "account-1"
    )
    manager.start(room, player.id)
    session = {
        "account_id": "account-1",
        "player_name": "反应玩家",
        "avatar_url": None,
        "is_guest": False,
    }
    get_session = AsyncMock(return_value=session)

    monkeypatch.setattr(arcade_realtime, "rooms", manager)
    monkeypatch.setattr(arcade_realtime, "active_sids", defaultdict(set))
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "save_session", AsyncMock())
    monkeypatch.setattr(sio, "enter_room", AsyncMock())
    monkeypatch.setattr(arcade_realtime, "broadcast_room", AsyncMock())

    response = await arcade_realtime.active_room("computer")

    assert response["snapshot"]["self"]["id"] == player.id
    assert response["membership"]["roomCode"] == room.code
    assert {key: response[key] for key in ("ok", "activeRoom", "roomCode", "gameKey", "playerId")} == {
        "ok": True,
        "activeRoom": True,
        "roomCode": room.code,
        "gameKey": "reaction",
        "playerId": player.id,
    }
    assert len(room.players) == 1
    assert arcade_realtime.active_sids[(room.code, player.id)] == {"computer"}
    assert session["arcade_room_code"] == room.code


async def test_abandon_notifies_all_current_session_tabs_and_clears_sockets(
    monkeypatch,
) -> None:
    manager = ArcadeRoomManager(build_engine_registry())
    room, player, _ = manager.create_room(
        "reaction", "反应玩家", "account-1"
    )
    manager.start(room, player.id)
    sessions = {
        "phone": {
            "account_id": "account-1",
            "arcade_room_code": room.code,
            "arcade_player_id": player.id,
        },
        "computer": {
            "account_id": "account-1",
            "arcade_room_code": room.code,
            "arcade_player_id": player.id,
        },
        "detached": {"account_id": "account-1"},
    }

    async def get_session(sid: str):
        return sessions[sid]

    emit = AsyncMock()
    leave_socket_room = AsyncMock()
    monkeypatch.setattr(arcade_realtime, "rooms", manager)
    monkeypatch.setattr(
        arcade_realtime,
        "active_sids",
        defaultdict(set, {(room.code, player.id): {"phone", "computer"}}),
    )
    monkeypatch.setattr(
        arcade_realtime,
        "account_sids",
        defaultdict(set, {"account-1": {"phone", "computer", "detached"}}),
    )
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "save_session", AsyncMock())
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "leave_room", leave_socket_room)
    monkeypatch.setattr(arcade_realtime, "broadcast_lobby", AsyncMock())

    response = await arcade_realtime.abandon_room(
        "phone", {"room_code": room.code, "player_id": player.id, "game_id": room.operation_id}
    )

    assert response == {"ok": True, "seatPreserved": False}
    assert room.code not in manager.rooms
    assert not arcade_realtime.active_sids
    assert {call.kwargs["to"] for call in emit.await_args_list} == {
        "phone",
        "computer",
        "detached",
    }
    assert leave_socket_room.await_count == 2
    assert sessions == {
        "phone": {"account_id": "account-1"},
        "computer": {"account_id": "account-1"},
        "detached": {"account_id": "account-1"},
    }


async def test_leaving_avalon_without_room_session_is_idempotent(
    monkeypatch,
) -> None:
    session = {"account_id": "account-1"}
    get_session = AsyncMock(return_value=session)
    save_session = AsyncMock()
    broadcast_lobby = AsyncMock()
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "save_session", save_session)
    monkeypatch.setattr(arcade_realtime, "broadcast_lobby", broadcast_lobby)

    response = await arcade_realtime.leave_room("socket-without-room")

    assert response == {"ok": True, "seatPreserved": False}
    save_session.assert_awaited_once_with(
        "socket-without-room",
        {"account_id": "account-1"},
    )


async def test_dissolving_avalon_uses_the_shared_arcade_lifecycle(
    monkeypatch,
) -> None:
    manager = ArcadeRoomManager(build_engine_registry())
    room, host, _ = manager.create_room(
        "avalon", "亚瑟", "account-1"
    )
    _, guest, _ = manager.join_room(
        room.code, "avalon", "兰斯洛特", "account-2"
    )
    sessions = {
        "host-socket": {
            "account_id": "account-1",
            "arcade_room_code": room.code,
            "arcade_player_id": host.id,
        },
        "guest-socket": {
            "account_id": "account-2",
            "arcade_room_code": room.code,
            "arcade_player_id": guest.id,
        },
    }

    async def get_session(sid: str):
        return sessions[sid]

    emit = AsyncMock()
    save_session = AsyncMock()
    leave_socket_room = AsyncMock()
    broadcast_lobby = AsyncMock()
    monkeypatch.setattr(arcade_realtime, "rooms", manager)
    monkeypatch.setattr(
        arcade_realtime,
        "active_sids",
        defaultdict(
            set,
            {
                (room.code, host.id): {"host-socket"},
                (room.code, guest.id): {"guest-socket"},
            },
        ),
    )
    monkeypatch.setattr(sio, "get_session", get_session)
    monkeypatch.setattr(sio, "emit", emit)
    monkeypatch.setattr(sio, "save_session", save_session)
    monkeypatch.setattr(sio, "leave_room", leave_socket_room)
    monkeypatch.setattr(arcade_realtime, "broadcast_lobby", broadcast_lobby)

    response = await arcade_realtime.dissolve_room(
        "host-socket", {"room_code": room.code, "player_id": host.id, "game_id": room.operation_id}
    )

    assert response == {"ok": True}
    assert room.code not in manager.rooms
    assert emit.await_count == 2
    assert all(call.args[0] == "arcade:closed" for call in emit.await_args_list)
    payloads = {
        call.kwargs["to"]: call.args[1] for call in emit.await_args_list
    }
    assert payloads["host-socket"]["silent"] is True
    assert payloads["guest-socket"] == {
        "roomCode": room.code,
        "playerId": guest.id,
        "membershipVersion": arcade_realtime.membership_states["account-2"]["membershipVersion"],
        "message": "房主已解散房间",
        "silent": False,
    }
    assert save_session.await_count == 2
    assert sessions == {
        "host-socket": {"account_id": "account-1"},
        "guest-socket": {"account_id": "account-2"},
    }
    assert not arcade_realtime.active_sids
    broadcast_lobby.assert_awaited_once()
