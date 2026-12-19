from backend.app.games.definition import (
    GameCapabilities,
    GameCatalogMetadata,
    GameRegistration,
)

from .engine import DeepwildEngine


DEEPWILD_GAME = GameRegistration(
    key="deepwild",
    engine_factory=DeepwildEngine,
    catalog=GameCatalogMetadata(
        order=96,
        name="深境纪元",
        min_players=2,
        max_players=2,
        players_label="1–2 人",
        description="带领居民挖掘异星矿脉，建设地表与地下据点，独自探险或双人合作。",
    ),
    capabilities=GameCapabilities(guests=True, spectators=False, first_player=False),
)
