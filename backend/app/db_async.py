"""Run complete synchronous transactions off the Socket.IO event loop."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from functools import partial
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
T = TypeVar("T")
_workers = ThreadPoolExecutor(max_workers=8, thread_name_prefix="hall-db")


async def run_db(operation: Callable[P, T], /, *args: P.args, **kwargs: P.kwargs) -> T:
    """Keep transaction ownership and request context on one bounded worker."""
    loop = asyncio.get_running_loop()
    work = loop.run_in_executor(_workers, copy_context().run, partial(operation, *args, **kwargs))
    try:
        return await asyncio.shield(work)
    except asyncio.CancelledError:
        # A running SQL transaction cannot be cancelled by releasing its room lock.
        try:
            await work
        finally:
            raise
