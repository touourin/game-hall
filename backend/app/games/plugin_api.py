"""Stable backend surface available to reviewed in-process game plugins."""

from backend.app.arcade.models import ArcadePlayer, ArcadeRoom, utc_now_iso
from backend.app.games.base import GameEngine, GameRuleError, PersistentEngine
from backend.app.games.persistent import PersistentSession, Resident

__all__ = [
    "ArcadePlayer",
    "ArcadeRoom",
    "GameEngine",
    "PersistentEngine",
    "PersistentSession",
    "Resident",
    "GameRuleError",
    "utc_now_iso",
]
