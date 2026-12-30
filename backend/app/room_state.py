from __future__ import annotations

import asyncio
import hashlib
import json
import pickle
import secrets
import sys
from datetime import datetime, timezone
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError

from .infrastructure import redis_url

ROOM_STATE_KEY = "game-hall:room-state:v1"
ROOM_HASH = "game-hall:room-state:v2"
RECEIPT = "game-hall:room-state:cutover:v2"
BATCH = b"@batch"
ACTIVE = b"@active"

# Only a verified writer may advance the manifest. A stale writer cannot
# recreate a missing hash, erase another generation or expose half a batch.
COMMIT = """
if redis.call('GET', KEYS[2]) ~= ARGV[6] or
   redis.call('HGET', KEYS[1], '@batch') ~= ARGV[1] or
   redis.call('HGET', KEYS[1], '@active') ~= ARGV[2] or
   redis.call('HLEN', KEYS[1]) ~= tonumber(ARGV[3]) then return 0 end
local last = 6 + tonumber(ARGV[5]) * 2
for i = 7, last, 2 do redis.call('HSET', KEYS[1], ARGV[i], ARGV[i+1]) end
for i = last + 1, #ARGV do redis.call('HDEL', KEYS[1], ARGV[i]) end
redis.call('HSET', KEYS[1], '@active', ARGV[4])
return 1
"""


def encode_snapshot(rooms: dict[str, Any]) -> bytes:
    """Legacy format, used only to test the offline converter."""
    return pickle.dumps({"version": 1, "arcade": rooms}, protocol=pickle.HIGHEST_PROTOCOL)


def decode_snapshot(payload: bytes) -> dict[str, Any]:
    # Only the private, trusted application Redis may supply pickle data.
    state = pickle.loads(payload)
    if not isinstance(state, dict) or state.get("version") != 1:
        raise ValueError("Unsupported room snapshot")
    return state


def encode_meta(value: dict[str, Any]) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def digest(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def room_field(code: str) -> bytes:
    if not isinstance(code, str) or not code or code.startswith("@"):
        raise ValueError("Invalid room field")
    return code.encode("ascii")


def encode_room(room: Any) -> bytes:
    return pickle.dumps(room, protocol=pickle.HIGHEST_PROTOCOL)


def manifest(batch: bytes, generation: int, hashes: dict[str, str]) -> bytes:
    return encode_meta({
        "version": 2, "batch": digest(batch), "generation": generation, "rooms": hashes,
    })


def empty_fields() -> dict[bytes, bytes]:
    batch = encode_meta({
        "version": 2, "id": secrets.token_hex(16), "source": 0,
        "cutoff": datetime.now(timezone.utc).isoformat(), "total": 0,
        "migrated": 0, "expired": {},
    })
    return {BATCH: batch, ACTIVE: manifest(batch, 0, {})}


async def active_fields(client: Redis) -> dict[bytes, bytes]:
    fields = await client.hgetall(ROOM_HASH)
    if not fields.get(BATCH) or await client.get(RECEIPT) != digest(fields[BATCH]).encode():
        raise RuntimeError("Missing or mismatched v2 cutover receipt")
    return fields


def read_fields(fields: dict[bytes, bytes]) -> tuple[dict, dict, dict[str, Any]]:
    if not fields.get(BATCH) or not fields.get(ACTIVE):
        raise RuntimeError("Missing or unfinished v2 room migration; writes are disabled")
    batch, active = json.loads(fields[BATCH]), json.loads(fields[ACTIVE])
    if not isinstance(batch, dict) or not isinstance(active, dict):
        raise ValueError("Invalid room metadata")
    hashes = active.get("rooms")
    generation = active.get("generation")
    if (batch.get("version") != 2 or batch.get("source") not in (0, 1)
            or not batch.get("id") or active.get("version") != 2
            or active.get("batch") != digest(fields[BATCH])
            or type(generation) is not int or generation < 0
            or not isinstance(hashes, dict) or len(fields) != len(hashes) + 2
            or batch["total"] != batch["migrated"] + sum(batch["expired"].values())
            or (generation == 0 and len(hashes) != batch["migrated"])
            or datetime.fromisoformat(batch["cutoff"]).tzinfo is None):
        raise ValueError("Invalid or incomplete room manifest")
    rooms = {}
    for code, expected in hashes.items():
        payload = fields.get(room_field(code))
        if not payload or digest(payload) != expected:
            raise ValueError("Missing or corrupted room field")
        room = pickle.loads(payload)
        if getattr(room, "code", None) != code:
            raise ValueError("Room field does not match its code")
        rooms[code] = room
    return batch, active, rooms


class RedisRoomStateStore:
    """Only a complete v2 batch can start a writer. Never fall back to v1."""

    def __init__(self, connection_url: str | None) -> None:
        self.client = (
            Redis.from_url(
                connection_url, decode_responses=False, socket_connect_timeout=2,
                socket_timeout=2, health_check_interval=30,
            )
            if connection_url is not None else None
        )
        self._lock = asyncio.Lock()
        self._batch = b""
        self._active = b""
        self._pending: bytes | None = None
        self._hashes: dict[str, str] = {}
        self._generation = 0
        self.first_restore_at: datetime | None = None
        self.ready = connection_url is None

    def _accept(self, marker: bytes, hashes: dict[str, str], generation: int) -> None:
        self._active = marker
        self._hashes = hashes
        self._generation = generation
        self._pending = None

    async def load(self) -> dict[str, Any] | None:
        if self.client is None:
            return None
        self.ready = False
        fields = await active_fields(self.client)
        batch, active, rooms = read_fields(fields)
        self._batch = fields[BATCH]
        self._accept(fields[ACTIVE], active["rooms"], active["generation"])
        self.first_restore_at = (
            datetime.fromisoformat(batch["cutoff"])
            if batch["source"] == 1 and self._generation == 0 else None
        )
        return {"version": 2, "arcade": rooms}

    async def _resolve_pending(self) -> None:
        # A timeout can mean the server applied the script but its reply was lost.
        # Accept only the previous or the exact attempted generation, fully read back.
        try:
            fields = await active_fields(self.client)
            _, active, _ = read_fields(fields)
            if fields[BATCH] != self._batch or fields[ACTIVE] not in (self._active, self._pending):
                raise RuntimeError("Unexpected room writer or batch")
            self._accept(fields[ACTIVE], active["rooms"], active["generation"])
        except (RedisError, TimeoutError):
            raise
        except Exception:
            self.ready = False
            raise

    async def save(self, state: dict[str, Any]) -> None:
        if self.client is None:
            return
        async with self._lock:
            if not self.ready or not self._active:
                raise RuntimeError("Room restoration incomplete; writes are disabled")
            if self._pending is not None:
                await self._resolve_pending()
            hashes: dict[str, str] = {}
            changes: list[bytes] = []
            for code, room in state["arcade"].items():
                if room.code != code:
                    raise ValueError("Room code changed before save")
                payload = encode_room(room)
                hashes[code] = digest(payload)
                if hashes[code] != self._hashes.get(code):
                    changes.extend((room_field(code), payload))
            removed = self._hashes.keys() - hashes.keys()
            if not changes and not removed:
                return
            marker = manifest(self._batch, self._generation + 1, hashes)
            self._pending = marker
            result = await self.client.eval(
                COMMIT, 2, ROOM_HASH, RECEIPT, self._batch, self._active, len(self._hashes) + 2,
                marker, len(changes) // 2, digest(self._batch), *changes, *map(room_field, removed),
            )
            if result != 1:
                self.ready = False
                raise RuntimeError("Room generation changed; writes are disabled")
            self._accept(marker, hashes, self._generation + 1)

    async def close(self) -> None:
        if self.client is not None:
            self.ready = False
            await self.client.aclose()


async def initialize_empty_hall() -> None:
    store = RedisRoomStateStore(redis_url())
    if store.client is None:
        raise RuntimeError("REDIS_URL is required")
    try:
        async with store.client.pipeline() as pipe:
            await pipe.watch(ROOM_STATE_KEY, ROOM_HASH, RECEIPT)
            if await pipe.exists(ROOM_STATE_KEY, ROOM_HASH, RECEIPT):
                raise RuntimeError("Room state already exists")
            fields = empty_fields()
            pipe.multi()
            pipe.set(RECEIPT, digest(fields[BATCH]))
            pipe.hset(ROOM_HASH, mapping=fields)
            await pipe.execute()
    finally:
        await store.close()


if __name__ == "__main__":
    if sys.argv[1:] != ["init-empty"]:
        raise SystemExit("Only for a verified first installation: python -m backend.app.room_state init-empty")
    asyncio.run(initialize_empty_hall())
