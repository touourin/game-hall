"""Run Deepwild's existing JS simulation without exposing a second server."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

_WORKER = Path(__file__).resolve().parents[4] / "deepwild" / "worker.cjs"
_process: asyncio.subprocess.Process | None = None
_lock = asyncio.Lock()


async def _stop() -> None:
    global _process
    child, _process = _process, None
    if child is not None:
        if child.returncode is None:
            try:
                child.kill()
            except ProcessLookupError:
                pass
        await child.communicate()


async def close_worker() -> None:
    async with _lock:
        await _stop()


async def _exchange(request: dict[str, Any]) -> dict[str, Any]:
    global _process
    if _process is None or _process.returncode is not None:
        _process = await asyncio.create_subprocess_exec(
            "node", str(_WORKER), stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE, limit=4 * 1024 * 1024,
        )
    assert _process.stdin is not None and _process.stdout is not None
    _process.stdin.write(json.dumps(request, separators=(",", ":")).encode() + b"\n")
    await _process.stdin.drain()
    reply = await _process.stdout.readline()
    if not reply:
        raise RuntimeError("Deepwild simulation stopped")
    result = json.loads(reply)
    if result.get("failed"):
        raise RuntimeError("Deepwild simulation rejected the step")
    return result


async def simulate(
    game_id: str,
    tick: int,
    seed: int,
    hard: bool,
    packet: str,
    actions: list[Any],
) -> dict[str, Any]:
    """Keep one bounded worker cache. Only send saved worlds on a cache miss."""
    request = dict(id=game_id, tick=tick, seed=seed, hard=hard, actions=actions)
    async with _lock:
        try:
            async with asyncio.timeout(4):
                reply = await _exchange(request)
                if reply.get("restore"):
                    if not packet:
                        raise RuntimeError("Missing Deepwild checkpoint")
                    reply = await _exchange({**request, "packet": packet})
                return reply
        except BaseException:
            # A cancelled read must never become another room's response.
            await _stop()
            raise
