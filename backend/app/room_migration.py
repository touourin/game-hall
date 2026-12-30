"""Convert a stopped hall's private Redis snapshot and verify the active batch."""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import secrets
from collections import Counter
from datetime import datetime, timezone
from typing import Any

from redis.asyncio import Redis

from .arcade.rooms import ArcadeRoomManager
from .infrastructure import redis_url
from .realtime import arcade_realtime, prepare_rooms, snapshot_rooms
from .room_state import (
    ACTIVE, BATCH, RECEIPT, ROOM_HASH, ROOM_STATE_KEY, active_fields, decode_snapshot, digest,
    encode_meta, encode_room, manifest, read_fields, room_field,
)

CHUNK_SIZE = 32


def _convert(source: bytes, cutoff: datetime) -> tuple[dict[bytes, bytes], dict[str, int]]:
    rooms = snapshot_rooms(decode_snapshot(source))
    manager = ArcadeRoomManager(arcade_realtime.engines)
    fields: dict[bytes, bytes] = {}
    expired: Counter[str] = Counter()
    for code, room in rooms.items():
        deadline = manager.offline_expires_at(room)
        if deadline is not None and deadline <= cutoff:
            reason = room.phase if room.phase in ("finished", "lobby") else (
                "solo" if manager.engine(room.game_key).max_players == 1 else "multiplayer"
            )
            expired[reason] += 1
            continue
        if not room.human_players:
            raise ValueError("Room has no restorable human seat")
        fields[room_field(code)] = encode_room(room)
    if len(rooms) != len(fields) + sum(expired.values()):
        raise ValueError("Unexplained room count difference")
    return fields, dict(expired)


def verify_fields(fields: dict[bytes, bytes], now: datetime | None = None) -> dict[str, Any]:
    """Independently rebuild the seat index without attaching sockets or writing data."""
    batch, active, rooms = read_fields(fields)
    current = now or datetime.now(timezone.utc)
    cutoff = datetime.fromisoformat(batch["cutoff"])
    first_load = active["generation"] == 0 and batch["source"] == 1
    restored = snapshot_rooms({"arcade": rooms})
    prepare_rooms(restored, cutoff if first_load else current)
    manager = ArcadeRoomManager(arcade_realtime.engines)
    manager.restore_rooms(restored, now=current)
    seats = sum(len(room.human_players) for room in manager.rooms.values())
    for room in manager.rooms.values():
        for player in room.human_players:
            if manager.active_room_for_account(player.account_id) != (room, player):
                raise ValueError("Seat index differs from the room roster")
    return {
        "status": "active", "batch": batch["id"], "cutoff": batch["cutoff"],
        "source": batch["source"], "total": batch["total"], "migrated": batch["migrated"],
        "expired": batch["expired"], "generation": active["generation"],
        "stored": len(rooms), "validNow": len(manager.rooms),
        "expiredSince": len(rooms) - len(manager.rooms), "seats": seats,
    }


async def _stage(client: Redis, batch: bytes, entries: dict[bytes, bytes]) -> None:
    async with client.pipeline() as pipe:
        await pipe.watch(ROOM_HASH, RECEIPT)
        if await pipe.exists(RECEIPT) or await pipe.hmget(ROOM_HASH, BATCH, ACTIVE) != [batch, None]:
            raise RuntimeError("Room batch changed or already activated")
        pipe.multi()
        pipe.hset(ROOM_HASH, mapping=entries)
        await pipe.execute()


async def migrate(
    client: Redis, source_revision: str, plugin_revision: str, *, now: datetime | None = None,
) -> dict[str, Any]:
    """A retry must use the same source bytes, revisions and original deadline anchor."""
    if not all(re.fullmatch(r"[0-9a-f]{40}", rev) for rev in (source_revision, plugin_revision)):
        raise ValueError("Expected full source and plugin commit IDs")
    async with client.pipeline() as pipe:
        await pipe.watch(ROOM_STATE_KEY, ROOM_HASH, RECEIPT)
        existing = await pipe.hgetall(ROOM_HASH)
        receipt = await pipe.get(RECEIPT)
        if ACTIVE in existing:
            if receipt != digest(existing[BATCH]).encode():
                raise RuntimeError("Cannot confirm the previous room cutover")
            return {**verify_fields(existing, now), "status": "already_active"}
        if receipt is not None:
            raise RuntimeError("Prior cutover detected; refusing to reimport v1")
        source = await pipe.get(ROOM_STATE_KEY)
        if not source:
            raise RuntimeError("Missing v1 source; do not initialize a replacement hall")
        identity = {
            "version": 2, "source": 1, "sourceDigest": digest(source),
            "sourceRevision": source_revision, "pluginRevision": plugin_revision,
        }
        if existing:
            previous = json.loads(existing[BATCH])
            if any(previous.get(k) != v for k, v in identity.items()):
                raise RuntimeError("Staged batch does not match the supplied source")
            cutoff = datetime.fromisoformat(previous["cutoff"])
            batch_id = previous["id"]
        else:
            cutoff = now or datetime.now(timezone.utc)
            batch_id = secrets.token_hex(16)
        fields, expired = _convert(source, cutoff)
        batch = encode_meta({
            **identity, "id": batch_id, "cutoff": cutoff.isoformat(),
            "total": len(fields) + sum(expired.values()),
            "migrated": len(fields), "expired": expired,
        })
        if existing and (existing.get(BATCH) != batch or existing.keys() - {BATCH} - fields.keys()):
            raise RuntimeError("Unexpected staged room or batch metadata")
        hashes = {key.decode("ascii"): digest(value) for key, value in fields.items()}
        marker = manifest(batch, 0, hashes)
        if not existing:
            # Validate all rooms, including cross-room seat uniqueness, before staging.
            initial = verify_fields({BATCH: batch, ACTIVE: marker, **fields}, cutoff)
            if initial["validNow"] != len(fields):
                raise ValueError("Unexplained expiry during migration")
            pipe.multi()
            pipe.hset(ROOM_HASH, BATCH, batch)
            await pipe.execute()

    keys = list(fields)
    for index in range(0, len(keys), CHUNK_SIZE):
        chunk = {key: fields[key] for key in keys[index:index + CHUNK_SIZE]}
        await _stage(client, batch, chunk)

    # Record a separate receipt so even losing the entire hash cannot make a
    # later invocation mistake a previously active v2 hall for a first migration.
    async with client.pipeline() as pipe:
        await pipe.watch(ROOM_STATE_KEY, ROOM_HASH, RECEIPT)
        if await pipe.exists(RECEIPT) or await pipe.get(ROOM_STATE_KEY) != source:
            raise RuntimeError("The old writer changed v1 during migration")
        staged = await pipe.hgetall(ROOM_HASH)
        if staged != {BATCH: batch, **fields}:
            raise RuntimeError("Staged rooms differ from the complete source records")
        staged[ACTIVE] = marker
        report = verify_fields(staged, cutoff)
        if report["validNow"] != len(fields):
            raise ValueError("Inconsistent migrated seat or expiry counts")
        pipe.multi()
        pipe.set(RECEIPT, digest(batch))
        pipe.hset(ROOM_HASH, ACTIVE, marker)
        await pipe.execute()
    current = await active_fields(client)
    if current != staged:
        raise RuntimeError("Activation result is uncertain; inspect the active batch")
    return report


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    convert = commands.add_parser("migrate")
    convert.add_argument("--writers-stopped", action="store_true", required=True)
    convert.add_argument("--source-revision", required=True)
    convert.add_argument("--plugin-revision", required=True)
    convert.add_argument("--wait-aof", action="store_true", help="Require local AOF acknowledgement")
    commands.add_parser("verify")
    args = parser.parse_args()
    url = redis_url()
    if not url:
        raise RuntimeError("REDIS_URL is required")
    # Keep WAITAOF on the same Redis connection as the cutover transaction.
    async with Redis.from_url(
        url, max_connections=1, socket_connect_timeout=3, socket_timeout=15,
    ) as client:
        if args.command == "verify":
            result = verify_fields(await active_fields(client))
        else:
            if args.wait_aof and not (await client.info("persistence"))["aof_enabled"]:
                raise RuntimeError("AOF is not enabled")
            result = await migrate(client, args.source_revision, args.plugin_revision)
            if args.wait_aof and result["status"] == "active":
                local, _ = await client.execute_command("WAITAOF", 1, 0, 5000)
                if local != 1:
                    raise RuntimeError("AOF acknowledgement missing; verify the active batch")
                result["aofConfirmed"] = True
        print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    asyncio.run(main())
