from __future__ import annotations

import asyncio
import logging
import os
import secrets
import time
from contextlib import suppress
from contextlib import asynccontextmanager
from pathlib import Path

import socketio
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response, status
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, model_validator
from starlette.concurrency import run_in_threadpool

from .access import access_signing_secret, access_token, verify_access_token
from .accounts import (
    EMAIL_MAX_LENGTH,
    RETIRED_AVATAR_PRESETS,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
    AccountError,
    EmailChallenge,
    account_store,
)
from .avatars import (
    MAX_AVATAR_UPLOAD_BYTES,
    AvatarValidationError,
    process_avatar_upload,
)
from .games.registry import GAME_CATALOG, GAME_NAMES, game_registration
from .db_async import run_db
from .email_delivery import (
    EmailDeliveryError,
    EmailDeliveryUnavailable,
    EmailPolicy,
    email_policy,
    send_verification_email,
    smtp_settings,
)
from .games.avalon.records import avalon_role_skin_progress as role_skin_progress
from .games.definition import GameRecordQueryError, GameRecords
from .games.deepwild.saves import DeepwildSaves
from .arcade.realtime import arcade_realtime
from .friend_api import install_friends
from .frontend_assets import FINGERPRINTED_ASSET
from .guests import GuestSessionError, guest_for_token, issue_guest_session
from .infrastructure import redis_status
from .logging_config import (
    bind_request_context,
    configure_logging,
    reset_request_context,
)
from .realtime import (
    close_game_engines,
    close_room_state_store,
    maintain_game_rooms,
    persist_room_state,
    replace_account_session_connections,
    resume_bot_turns,
    resume_realtime_games,
    restore_room_state,
    room_state_store,
    sio,
    warm_game_engines,
)
from .release_control import PAUSED


logger = logging.getLogger(__name__)
DEFAULT_GAME_RECORDS = GameRecords()


def validate_record_query(
    game: str | None,
    mode: str | None,
    variant: str | None,
) -> None:
    definition = game_registration(game)
    records = definition.records if definition else DEFAULT_GAME_RECORDS
    try:
        records.validate_query(mode, variant)
    except GameRecordQueryError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@asynccontextmanager
async def lifespan(_: FastAPI):
    log_dir = configure_logging()
    restored = False
    cleanup_task: asyncio.Task[None] | None = None
    warmup_task: asyncio.Task[None] | None = None
    control = arcade_realtime.release
    try:
        control.start(log_dir, room_state_store)
        logger.info(
            "Game hall is starting",
            extra={
                "event": "application.starting",
                "log_dir": str(log_dir),
            },
        )
        access_signing_secret()
        await run_db(account_store().initialize)
        arcade_realtime.engines["deepwild"].saves = DeepwildSaves(account_store().engine)
        await restore_room_state()
        restored = True
        warmup_task = asyncio.create_task(
            warm_game_engines(),
            name="game-engine-warmup",
        )
        await resume_bot_turns()
        await resume_realtime_games()
        cleanup_task = asyncio.create_task(maintain_game_rooms())
        await control.listen()
        logger.info(
            "Game hall is ready",
            extra={"event": "application.ready"},
        )
        yield
    except Exception:
        logger.exception(
            "Application lifecycle failed",
            extra={"event": "application.failed"},
        )
        raise
    finally:
        if warmup_task is not None:
            warmup_task.cancel()
            with suppress(asyncio.CancelledError):
                await warmup_task
        if cleanup_task is not None:
            cleanup_task.cancel()
            with suppress(asyncio.CancelledError):
                await cleanup_task
        try:
            await close_game_engines()
            if restored and control.running:
                for room in arcade_realtime.rooms.rooms.values():
                    if room.game_key == "deepwild":
                        await arcade_realtime.engines["deepwild"].checkpoint_async(room)
                await persist_room_state()
        finally:
            try:
                await close_room_state_store()
            finally:
                await control.close()
        logger.info(
            "Game hall stopped",
            extra={"event": "application.stopped"},
        )


api = FastAPI(title="Game Hall", version="0.2.0", lifespan=lifespan)


@api.middleware("http")
async def log_http_request(request: Request, call_next):
    read = request.method in {"GET", "HEAD", "OPTIONS"}
    # Authenticated GETs may also clean up expired SQL sessions. Drain them
    # without making lobby polling a reason to postpone a release.
    if not read or (request.url.path.startswith("/api/") and request.url.path != "/api/health"):
        with arcade_realtime.release.operation(background=read) as accepted:
            if not accepted:
                return JSONResponse(
                    PAUSED, status_code=503,
                    headers={"Retry-After": "2", "X-Game-Hall-Maintenance": "1", "Cache-Control": "no-store"},
                )
            return await _log_http_request(request, call_next)
    return await _log_http_request(request, call_next)


async def _log_http_request(request: Request, call_next):
    request_id = secrets.token_hex(8)
    raw_path = request.url.path
    path = (
        "/api/avatars/:token"
        if raw_path.startswith("/api/avatars/")
        else raw_path
    )
    tokens = bind_request_context(request_id, request.method, path)
    started_at = time.perf_counter()
    client_ip = request.client.host if request.client else None
    try:
        response = await call_next(request)
    except Exception:
        duration_ms = round((time.perf_counter() - started_at) * 1000, 2)
        logger.exception(
            "Unhandled HTTP request failure",
            extra={
                "client_ip": client_ip,
                "duration_ms": duration_ms,
                "event": "http.failed",
                "method": request.method,
                "path": path,
                "status_code": 500,
            },
        )
        raise
    else:
        duration_ms = round((time.perf_counter() - started_at) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        if response.status_code in (200, 304) and FINGERPRINTED_ASSET.fullmatch(raw_path):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif response.headers.get("content-type", "").startswith("text/html"):
            response.headers["Cache-Control"] = "no-cache"
        if raw_path.startswith("/api/friends"):
            response.headers["Cache-Control"] = "private, no-store"
        log_level = (
            logging.ERROR
            if response.status_code >= 500
            else logging.WARNING
            if response.status_code >= 400
            else logging.DEBUG
            if path == "/api/health"
            else logging.INFO
        )
        logger.log(
            log_level,
            "HTTP request completed",
            extra={
                "client_ip": client_ip,
                "duration_ms": duration_ms,
                "event": "http.completed",
                "method": request.method,
                "path": path,
                "status_code": response.status_code,
            },
        )
        return response
    finally:
        reset_request_context(tokens)


class RegisterRequest(BaseModel):
    username: str = Field(
        min_length=USERNAME_MIN_LENGTH,
        max_length=USERNAME_MAX_LENGTH,
    )
    player_name: str = Field(min_length=1, max_length=12)
    password: str = Field(min_length=6, max_length=128)
    email: str | None = Field(
        default=None,
        min_length=3,
        max_length=EMAIL_MAX_LENGTH,
    )
    email_code: str | None = Field(default=None, min_length=6, max_length=6)

    @model_validator(mode="after")
    def validate_optional_email_verification(self):
        if bool(self.email) != bool(self.email_code):
            raise ValueError("填写邮箱后必须输入邮箱验证码")
        return self


class LoginRequest(BaseModel):
    username: str = Field(
        min_length=USERNAME_MIN_LENGTH,
        max_length=USERNAME_MAX_LENGTH,
    )
    password: str = Field(min_length=6, max_length=128)


class GuestRequest(BaseModel):
    player_name: str = Field(min_length=1, max_length=12)


class RenamePlayerRequest(BaseModel):
    player_name: str = Field(min_length=1, max_length=12)


class MigrateUsernameRequest(BaseModel):
    username: str = Field(
        min_length=USERNAME_MIN_LENGTH,
        max_length=USERNAME_MAX_LENGTH,
    )


class AvatarPresetRequest(BaseModel):
    preset: str = Field(min_length=2, max_length=32)


class EmailCodeRequest(BaseModel):
    email: str = Field(min_length=3, max_length=EMAIL_MAX_LENGTH)


class EmailVerificationRequest(EmailCodeRequest):
    code: str = Field(min_length=6, max_length=6)


class EmailUnbindRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class PasswordResetCodeRequest(BaseModel):
    identifier: str = Field(min_length=2, max_length=EMAIL_MAX_LENGTH)


class PasswordResetConfirmRequest(PasswordResetCodeRequest):
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=6, max_length=128)


def bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    return token


def require_front_door(access_header: str | None) -> None:
    if not verify_access_token(access_header):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="访问凭证无效",
        )


def game_hall_access_header(
    x_game_hall_access: str | None = Header(
        default=None, alias="X-Game-Hall-Access"
    ),
    x_avalon_access: str | None = Header(
        default=None, alias="X-Avalon-Access"
    ),
) -> str | None:
    """Prefer the game-hall header while accepting old deployed clients."""
    return x_game_hall_access or x_avalon_access


def require_account_session(
    authorization: str | None, access_header: str | None
):
    require_front_door(access_header)
    account = account_store().account_for_token(bearer_token(authorization))
    if account is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="登录状态已失效",
        )
    return account


def friend_account_id(
    authorization: str | None = Header(default=None),
    access: str | None = Depends(game_hall_access_header),
) -> str:
    return require_account_session(authorization, access).id


install_friends(api, friend_account_id)


def require_identity_session(
    authorization: str | None, access_header: str | None
):
    require_front_door(access_header)
    token = bearer_token(authorization)
    identity = account_store().account_for_token(token) or guest_for_token(token)
    if identity is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="登录状态已失效",
        )
    return identity


@api.get("/api/deepwild/saves")
async def deepwild_saves(
    response: Response,
    authorization: str | None = Header(default=None),
    access: str | None = Depends(game_hall_access_header),
):
    identity = await run_db(require_identity_session, authorization, access)
    store = DeepwildSaves(account_store().engine)
    saves = await run_db(store.list_for, identity.id)
    # A returning partner may find an already-open private lobby, even if
    # the invitation was sent on another device. Never list a stranger's room.
    available = {}
    for room in arcade_realtime.rooms.rooms.values():
        if room.game_key != "deepwild" or room.phase not in {"lobby", "playing"}:
            continue
        entry = room.state.progress
        if not entry or identity.id not in entry.members:
            continue
        seated = any(p.account_id == identity.id for p in room.human_players)
        if seated or (room.phase == "lobby" and room.has_online_humans):
            available[entry.id] = room.code
    for item in saves:
        if item["id"] in available:
            item["roomCode"] = available[item["id"]]
    response.headers["Cache-Control"] = "private, no-store"
    return {"ok": True, "saves": saves}


def _account_error_status(error: AccountError) -> int:
    message = str(error)
    if "每天最多" in message or "额度" in message or "等待" in message:
        return status.HTTP_429_TOO_MANY_REQUESTS
    return status.HTTP_400_BAD_REQUEST


def delivery_policy() -> EmailPolicy:
    try:
        smtp_settings()
        return email_policy()
    except EmailDeliveryUnavailable as error:
        raise HTTPException(503, "邮箱验证码服务暂不可用，请稍后再试") from error


@api.get("/api/auth/capabilities")
def auth_capabilities(response: Response) -> dict[str, bool | int]:
    response.headers["Cache-Control"] = "no-store"
    try:
        delivery_policy()
        email_available = True
    except HTTPException:
        email_available = False
    return {
        "emailVerification": email_available,
        "clientProtocolMin": 1,
        "clientProtocolMax": 1,
    }


async def _deliver_email_challenge(challenge: EmailChallenge) -> None:
    policy = email_policy()
    try:
        await run_in_threadpool(
            send_verification_email,
            challenge.email,
            challenge.code,
            challenge.purpose,
            ttl_minutes=policy.code_ttl_minutes,
        )
    except EmailDeliveryError as error:
        await run_db(account_store().cancel_email_challenge, challenge.id)
        logger.exception(
            "Verification email delivery failed",
            extra={
                "account_id": challenge.account_id,
                "event": "account.email.delivery_failed",
                "purpose": challenge.purpose,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="验证码发送失败，请稍后重试",
        ) from error


@api.get("/api/health")
def health() -> dict[str, str]:
    if not arcade_realtime.release.running:
        raise HTTPException(
            status_code=503, detail="服务正在更新",
            headers={"Retry-After": "2", "X-Game-Hall-Maintenance": "1", "Cache-Control": "no-store"},
        )
    try:
        account_store().ping()
        cache_status = redis_status()
    except Exception as error:
        logger.exception(
            "Infrastructure health check failed",
            extra={"event": "health.failed"},
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="基础服务暂不可用",
        ) from error
    return {
        "status": "ok",
        "database": "ok",
        "redis": cache_status,
    }


@api.post("/api/access/session")
async def create_access_session() -> dict[str, str | bool]:
    """Issue the internal transport token without a user-facing password gate."""
    return {"ok": True, "token": access_token()}


@api.get("/api/access/status")
async def access_status(
    authorization: str | None = Header(default=None),
) -> dict[str, bool]:
    if not verify_access_token(bearer_token(authorization)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="访问凭证无效",
        )
    return {"ok": True}


@api.post("/api/auth/register")
def register_account(
    payload: RegisterRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        account, token = account_store().register(
            payload.username,
            payload.password,
            payload.player_name,
            email=payload.email,
            email_code=payload.email_code,
            policy=email_policy() if payload.email else None,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    return {"ok": True, "token": token, "account": account.as_dict()}


@api.post("/api/auth/register/email/code")
async def request_registration_email_code(
    payload: EmailCodeRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        policy = delivery_policy()
        challenge = await run_db(
            account_store().begin_registration_email_verification,
            payload.email,
            policy,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=_account_error_status(error),
            detail=str(error),
        ) from error
    await _deliver_email_challenge(challenge)
    logger.info(
        "Registration email verification requested",
        extra={"event": "account.registration_email.requested"},
    )
    return {
        "ok": True,
        "expiresAt": challenge.expires_at,
        "message": (
            "验证码已经发送，请在 "
            f"{policy.code_ttl_minutes} 分钟内完成注册"
        ),
    }


@api.post("/api/auth/login")
async def login_account(
    payload: LoginRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        account, token = await run_db(
            account_store().login,
            payload.username,
            payload.password,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(error),
        ) from error
    try:
        await replace_account_session_connections(account.id)
    except Exception:
        # The database token has already been replaced, so stale sockets will
        # still be rejected by per-event validation. A transient notification
        # failure must not hide the new valid token from the player.
        logger.exception(
            "Failed to notify previous account login connections",
            extra={
                "account_id": account.id,
                "event": "account.session_notification_failed",
            },
        )
    return {"ok": True, "token": token, "account": account.as_dict()}


@api.post("/api/auth/password-reset/code")
async def request_password_reset_code(
    payload: PasswordResetCodeRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        policy = delivery_policy()
        challenge = await run_db(
            account_store().begin_password_reset,
            payload.identifier,
            policy,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=_account_error_status(error),
            detail=str(error),
        ) from error
    if challenge is None:
        return {
            "ok": True,
            "sent": False,
            "message": "未找到已绑定邮箱的账号，无法发送验证码",
        }
    await _deliver_email_challenge(challenge)
    logger.info(
        "Password reset email requested",
        extra={
            "account_id": challenge.account_id,
            "event": "account.password_reset.requested",
        },
    )
    return {
        "ok": True,
        "sent": True,
        "message": "验证码已经发送到账号绑定的邮箱",
    }


@api.post("/api/auth/password-reset/confirm")
async def confirm_password_reset(
    payload: PasswordResetConfirmRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        account_id = await run_db(
            account_store().reset_password_with_code,
            payload.identifier,
            payload.code,
            payload.new_password,
            email_policy(),
        )
    except (AccountError, EmailDeliveryUnavailable) as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    try:
        await replace_account_session_connections(account_id)
    except Exception:
        logger.exception(
            "Failed to notify sessions after password reset",
            extra={
                "account_id": account_id,
                "event": "account.password_reset_notification_failed",
            },
        )
    logger.info(
        "Account password reset completed",
        extra={
            "account_id": account_id,
            "event": "account.password_reset.completed",
        },
    )
    return {"ok": True, "message": "密码已经重置，请使用新密码登录"}


@api.post("/api/auth/guest")
def create_guest_session(
    payload: GuestRequest,
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_front_door(game_hall_access)
    try:
        guest, token = issue_guest_session(payload.player_name)
    except GuestSessionError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Guest session created",
        extra={"account_id": guest.id, "event": "guest.created"},
    )
    return {"ok": True, "token": token, "account": guest.as_dict()}


@api.get("/api/auth/me")
def current_account(
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    identity = require_identity_session(authorization, game_hall_access)
    return {"ok": True, "account": identity.as_dict()}


@api.post("/api/auth/me/email/code")
async def request_email_binding_code(
    payload: EmailCodeRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = await run_db(require_account_session, authorization, game_hall_access)
    try:
        policy = delivery_policy()
        challenge = await run_db(
            account_store().begin_email_binding,
            account.id,
            payload.email,
            policy,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=_account_error_status(error),
            detail=str(error),
        ) from error
    await _deliver_email_challenge(challenge)
    logger.info(
        "Account email verification requested",
        extra={
            "account_id": account.id,
            "event": "account.email.verification_requested",
        },
    )
    return {
        "ok": True,
        "expiresAt": challenge.expires_at,
        "message": (
            "验证码已经发送，请在 "
            f"{policy.code_ttl_minutes} 分钟内完成绑定"
        ),
    }


@api.post("/api/auth/me/email/verify")
def verify_account_email(
    payload: EmailVerificationRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    try:
        updated = account_store().verify_and_bind_email(
            account.id,
            payload.email,
            payload.code,
            email_policy(),
        )
    except (AccountError, EmailDeliveryUnavailable) as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Account email verified",
        extra={
            "account_id": account.id,
            "event": "account.email.verified",
        },
    )
    return {
        "ok": True,
        "account": updated.as_dict(),
        "message": "邮箱绑定成功",
    }


@api.post("/api/auth/me/email/unbind/code")
async def request_email_unbind_code(
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = await run_db(require_account_session, authorization, game_hall_access)
    try:
        policy = delivery_policy()
        challenge = await run_db(
            account_store().begin_email_unbinding,
            account.id,
            policy,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=_account_error_status(error),
            detail=str(error),
        ) from error
    await _deliver_email_challenge(challenge)
    logger.info(
        "Account email unbinding requested",
        extra={
            "account_id": account.id,
            "event": "account.email.unbinding_requested",
        },
    )
    return {
        "ok": True,
        "expiresAt": challenge.expires_at,
        "message": (
            "解绑验证码已经发送到当前邮箱，请在 "
            f"{policy.code_ttl_minutes} 分钟内完成验证"
        ),
    }


@api.post("/api/auth/me/email/unbind")
def unbind_account_email(
    payload: EmailUnbindRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    try:
        updated = account_store().verify_and_unbind_email(
            account.id,
            payload.code,
            email_policy(),
        )
    except (AccountError, EmailDeliveryUnavailable) as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Account email unbound",
        extra={
            "account_id": account.id,
            "event": "account.email.unbound",
        },
    )
    return {
        "ok": True,
        "account": updated.as_dict(),
        "message": "邮箱已经解绑",
    }


@api.patch("/api/auth/me")
def rename_current_account(
    payload: RenamePlayerRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    try:
        renamed = account_store().rename_player(
            account.id, payload.player_name
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    return {"ok": True, "account": renamed.as_dict()}


@api.patch("/api/auth/me/username")
def migrate_current_account_username(
    payload: MigrateUsernameRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    try:
        updated = account_store().migrate_username(
            account.id,
            payload.username,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Legacy account username migrated",
        extra={
            "account_id": account.id,
            "event": "account.username.migrated",
        },
    )
    return {"ok": True, "account": updated.as_dict()}


@api.patch("/api/auth/me/avatar")
def select_current_avatar_preset(
    payload: AvatarPresetRequest,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    try:
        updated = account_store().set_avatar_preset(
            account.id,
            payload.preset,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Account avatar preset changed",
        extra={
            "account_id": account.id,
            "avatar_preset": payload.preset,
            "event": "account.avatar.preset_changed",
        },
    )
    return {"ok": True, "account": updated.as_dict()}


@api.put("/api/auth/me/avatar")
async def upload_current_avatar(
    request: Request,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = await run_db(require_account_session, authorization, game_hall_access)
    declared_length = request.headers.get("content-length")
    if declared_length is not None:
        try:
            if int(declared_length) > MAX_AVATAR_UPLOAD_BYTES:
                raise AvatarValidationError(
                    "头像图片不能超过 8 MB",
                    reason="too_large",
                )
        except AvatarValidationError as error:
            logger.warning(
                "Account avatar upload rejected",
                extra={
                    "account_id": account.id,
                    "event": "account.avatar.upload_rejected",
                    "reason": error.reason,
                },
            )
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=str(error),
            ) from error
        except ValueError:
            pass

    payload = await request.body()
    try:
        avatar_data, mime_type = process_avatar_upload(payload)
    except AvatarValidationError as error:
        logger.warning(
            "Account avatar upload rejected",
            extra={
                "account_id": account.id,
                "event": "account.avatar.upload_rejected",
                "reason": error.reason,
                "upload_bytes": len(payload),
            },
        )
        raise HTTPException(
            status_code=(
                status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
                if error.reason == "too_large"
                else status.HTTP_400_BAD_REQUEST
            ),
            detail=str(error),
        ) from error

    try:
        updated = await run_db(
            account_store().set_custom_avatar,
            account.id,
            avatar_data,
            mime_type,
        )
    except AccountError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        ) from error
    logger.info(
        "Account avatar uploaded",
        extra={
            "account_id": account.id,
            "event": "account.avatar.uploaded",
            "mime_type": mime_type,
            "stored_bytes": len(avatar_data),
            "upload_bytes": len(payload),
        },
    )
    return {"ok": True, "account": updated.as_dict()}


@api.get("/api/avatars/{avatar_token}")
def custom_avatar(avatar_token: str) -> Response:
    avatar = account_store().custom_avatar(avatar_token)
    if avatar is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="头像不存在",
        )
    data, mime_type = avatar
    return Response(
        content=data,
        media_type=mime_type,
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@api.post("/api/auth/logout")
def logout_account(
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict[str, bool]:
    require_front_door(game_hall_access)
    account_store().logout(bearer_token(authorization))
    return {"ok": True}


@api.get("/api/stats/me")
def personal_stats(
    game: str | None = None,
    mode: str | None = None,
    variant: str | None = None,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    if game is not None and game not in GAME_NAMES:
        raise HTTPException(status_code=404, detail="没有找到这个游戏")
    validate_record_query(game, mode, variant)
    return {
        "ok": True,
        "summary": account_store().summary_for_account(
            account.id,
            game_key=game,
            game_mode=mode,
            game_variant=variant,
        ),
        "history": account_store().history_for_account(
            account.id,
            game_key=game,
            game_mode=mode,
            game_variant=variant,
        ),
    }


@api.get("/api/games/avalon/role-skins/me")
def avalon_role_skin_progress(
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    store = account_store()
    store.initialize()
    return {
        "ok": True,
        "progress": role_skin_progress(store.engine, account.id),
    }


@api.get("/api/leaderboard")
def leaderboard(
    game: str,
    mode: str | None = None,
    variant: str | None = None,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_identity_session(authorization, game_hall_access)
    if game not in GAME_NAMES:
        raise HTTPException(status_code=404, detail="没有找到这个游戏")
    validate_record_query(game, mode, variant)
    return {
        "ok": True,
        "players": account_store().leaderboard(
            game_key=game,
            game_mode=mode,
            game_variant=variant,
        ),
    }


@api.get("/api/games")
def game_catalog(
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    require_identity_session(authorization, game_hall_access)
    return {"ok": True, "games": GAME_CATALOG}


@api.get("/api/matches/{match_id}")
def match_detail(
    match_id: str,
    authorization: str | None = Header(default=None),
    game_hall_access: str | None = Depends(game_hall_access_header),
) -> dict:
    account = require_account_session(authorization, game_hall_access)
    match = account_store().match_for_account(match_id, account.id)
    if match is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="没有找到这场战绩",
        )
    return {"ok": True, "match": match}


frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
retired_avatar_paths = {
    f"avatars/{old}.webp": f"/avatars/{new}.webp"
    for old, new in RETIRED_AVATAR_PRESETS.items()
}


class FrontendAssets(StaticFiles):
    """Keep open tabs working across releases without serving stale entry pages."""

    def __init__(self, current: Path, retained: str | None) -> None:
        super().__init__(directory=current if current.is_dir() else None)
        self.retained = StaticFiles(directory=Path(retained) / "assets") if retained else None

    def lookup_path(self, path: str) -> tuple[str, os.stat_result | None]:
        result = super().lookup_path(path)
        if result[1] is None and self.retained and FINGERPRINTED_ASSET.fullmatch("/assets/" + path):
            return self.retained.lookup_path(path)
        return result


api.mount(
    "/assets",
    FrontendAssets(frontend_dist / "assets", os.getenv("GAME_HALL_RELEASE_ASSETS")),
    name="assets",
)


@api.get("/{path:path}", include_in_schema=False)
async def serve_spa(path: str):
    if path in retired_avatar_paths:
        return RedirectResponse(retired_avatar_paths[path])
    requested_file = (frontend_dist / path).resolve()
    if not requested_file.is_relative_to(frontend_dist):
        raise HTTPException(status_code=404)
    if path and requested_file.is_file():
        return FileResponse(requested_file)
    if path == "assets" or requested_file.suffix:
        raise HTTPException(status_code=404)
    index_file = frontend_dist / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "message": "前端尚未构建，请在开发模式打开 Vite 地址，或先执行前端构建。"
    }


app = socketio.ASGIApp(sio, other_asgi_app=api)
