from __future__ import annotations

from typing import TYPE_CHECKING, Any, Protocol, runtime_checkable

if TYPE_CHECKING:
    from backend.app.arcade.models import ArcadePlayer, ArcadeRoom
    from backend.app.games.persistent import PersistentSession


class GameRuleError(ValueError):
    """Raised when a player submits an action that violates game rules."""


@runtime_checkable
class LobbyViewProvider(Protocol):
    """Optional waiting-room details, available before start initializes a match."""

    def lobby_view(self, room: ArcadeRoom, viewer: ArcadePlayer) -> dict[str, Any]: ...


class GameEngine(Protocol):
    key: str
    name: str
    min_players: int
    max_players: int

    def initial_state(self) -> Any: ...

    def start(self, room: ArcadeRoom) -> None: ...

    def act(
        self,
        room: ArcadeRoom,
        player: ArcadePlayer,
        action: str,
        payload: dict[str, Any],
    ) -> None: ...

    def view(self, room: ArcadeRoom, viewer: ArcadePlayer) -> dict[str, Any]:
        """Return this player's view of an in-progress or finished match."""
        ...

    def player_result(
        self, room: ArcadeRoom, player: ArcadePlayer
    ) -> tuple[str, str, bool]: ...


class PersistentEngine(Protocol):
    """A long-lived game has no match, spectators, or result lifecycle."""

    key: str
    name: str
    min_players: int
    max_players: int

    def command(self, ctx: PersistentSession, action: str, payload: dict) -> Any: ...

    def snapshot(self, ctx: PersistentSession) -> dict: ...


RegisteredEngine = GameEngine | PersistentEngine
