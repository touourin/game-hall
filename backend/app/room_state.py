from __future__ import annotations

import asyncio
import hashlib
import pickle
import sys
from typing import Any

from redis.asyncio import Redis

from .infrastructure import redis_url

ROOM_STATE_KEY = "game-hall:room-state:v1"


def encode_snapshot(rooms: dict[str, Any]) -> bytes:
    return pickle.dumps({"version": 1, "arcade": rooms}, protocol=pickle.HIGHEST_PROTOCOL)


def decode_snapshot(payload: bytes) -> dict[str, Any]:
    # Only the private, trusted application Redis may supply pickle data.
    state = pickle.loads(payload)
    if not isinstance(state, dict) or state.get("version") != 1:
        raise ValueError("Unsupported room snapshot")
    return state


class RedisRoomStateStore:
    """Keep writes disabled until the complete account index has been rebuilt."""

    def __init__(self, connection_url: str | None) -> None:
        self.client = (
            Redis.from_url(
                connection_url,
                decode_responses=False,
                socket_connect_timeout=2,
                socket_timeout=2,
                health_check_interval=30,
            )
            if connection_url is not None
            else None
        )
        self._last_digest: bytes | None = None
        self.ready = connection_url is None

    async def load(self) -> dict[str, Any] | None:
        if self.client is None:
            return None
        self.ready = False
        payload = await self.client.get(ROOM_STATE_KEY)
        if payload is None:
            raise RuntimeError("Missing room snapshot; verify Redis before initializing a new hall")
        state = decode_snapshot(payload)
        self._last_digest = hashlib.sha256(payload).digest()
        return state

    async def save(self, state: dict[str, Any]) -> None:
        if self.client is None:
            return
        if not self.ready:
            raise RuntimeError("Room restoration incomplete; writes are disabled")
        payload = encode_snapshot(state["arcade"])
        digest = hashlib.sha256(payload).digest()
        if digest != self._last_digest:
            await self.client.set(ROOM_STATE_KEY, payload)
            self._last_digest = digest

    async def close(self) -> None:
        if self.client is not None:
            self.ready = False
            await self.client.aclose()


async def initialize_empty_hall() -> None:
    store = RedisRoomStateStore(redis_url())
    if store.client is None:
        raise RuntimeError("REDIS_URL is required")
    try:
        if not await store.client.set(ROOM_STATE_KEY, encode_snapshot({}), nx=True):
            raise RuntimeError("Room state already exists")
    finally:
        await store.close()


if __name__ == "__main__":
    if sys.argv[1:] != ["init-empty"]:
        raise SystemExit("Only for a verified first installation: python -m backend.app.room_state init-empty")
    asyncio.run(initialize_empty_hall())
