from __future__ import annotations

from collections.abc import Iterable

import pytest

from backend.app.arcade.models import ArcadePlayer, ArcadeRoom
from backend.app.games.base import GameRuleError
from backend.app.games.monopoly.engine import (
    MonopolyEngine,
    PropertyOwnership,
)
from backend.app.games.registry import build_engine_registry


class FixedRng:
    def __init__(
        self,
        dice: Iterable[int] = (),
        events: Iterable[int] = (),
    ) -> None:
        self.dice = iter(dice)
        self.events = iter(events)

    def randint(self, _minimum: int, _maximum: int) -> int:
        return next(self.dice)

    def randrange(self, _stop: int) -> int:
        return next(self.events)


def make_room(
    engine: MonopolyEngine,
    count: int = 2,
    options: dict | None = None,
) -> ArcadeRoom:
    players = [
        ArcadePlayer(
            id=f"p{seat}",
            account_id=f"a{seat}",
            name=f"玩家{seat + 1}",
            token_hash=f"token-{seat}",
            seat=seat,
        )
        for seat in range(count)
    ]
    room = ArcadeRoom(
        code="RICH",
        game_key="monopoly",
        host_id=players[0].id,
        players=players,
        state=engine.initial_state(),
        options=options or {"startingCash": 8_000, "maxRounds": 20},
    )
    engine.start(room)
    return room


def test_monopoly_is_registered_as_a_two_to_four_player_game() -> None:
    engine = build_engine_registry()["monopoly"]

    assert engine.name == "大富翁"
    assert engine.min_players == 2
    assert engine.max_players == 4


def test_monopoly_validates_room_options() -> None:
    engine = MonopolyEngine()

    assert engine.room_options({}) == {
        "startingCash": 8_000,
        "maxRounds": 20,
    }
    with pytest.raises(GameRuleError, match="起始资金"):
        engine.room_options({"startingCash": 7_000})
    with pytest.raises(GameRuleError, match="回合"):
        engine.room_options({"maxRounds": 99})


def test_player_can_buy_property_and_collect_rent() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1, 1, 1]))
    room = make_room(engine)
    first, second = room.players
    room.state.positions[first.id] = 23

    engine.act(room, first, "roll", {})

    assert room.state.positions[first.id] == 1
    assert room.state.turn_stage == "await_purchase"
    assert room.state.cash[first.id] == 9_200

    engine.act(room, first, "buy_property", {})

    assert room.state.ownership[1].owner_id == first.id
    assert room.state.cash[first.id] == 8_400
    assert room.state.current_player_id == second.id

    room.state.positions[second.id] = 23
    engine.act(room, second, "roll", {})

    assert room.state.cash[second.id] == 9_040
    assert room.state.cash[first.id] == 8_560
    assert room.state.current_player_id == first.id


def test_complete_color_group_doubles_rent_and_allows_upgrades() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1]))
    room = make_room(engine)
    first = room.players[0]
    room.state.ownership[1] = PropertyOwnership(first.id)
    room.state.ownership[3] = PropertyOwnership(first.id)
    room.state.positions[first.id] = 23

    engine.act(room, first, "roll", {})

    assert room.state.turn_stage == "await_upgrade"
    view = engine.view(room, first)
    assert view["currentCell"]["rent"] == 320
    assert view["currentCell"]["groupComplete"] is True

    engine.act(room, first, "upgrade_property", {})

    assert room.state.ownership[1].houses == 1
    assert room.state.cash[first.id] == 8_800
    assert engine.view(room, first)["board"][1]["rent"] == 320


def test_go_to_jail_skips_the_players_next_turn() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1]))
    room = make_room(engine)
    first, second = room.players
    room.state.positions[first.id] = 16

    engine.act(room, first, "roll", {})

    assert room.state.positions[first.id] == 6
    assert room.state.jailed_turns[first.id] == 1
    assert room.state.current_player_id == second.id

    room.state.current_player_id = first.id
    engine.act(room, first, "roll", {})

    assert room.state.jailed_turns[first.id] == 0
    assert room.state.last_roll is None
    assert room.state.current_player_id == second.id


def test_unpaid_rent_causes_bankruptcy_and_transfers_properties() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1]))
    room = make_room(engine, 3)
    debtor, owner, third = room.players
    room.state.positions[debtor.id] = 19
    room.state.cash[debtor.id] = 100
    room.state.ownership[21] = PropertyOwnership(owner.id, houses=3)
    room.state.ownership[1] = PropertyOwnership(debtor.id, houses=1)

    engine.act(room, debtor, "roll", {})

    assert debtor.id in room.state.bankrupt_ids
    assert room.state.ownership[1].owner_id == owner.id
    assert room.state.ownership[1].houses == 0
    assert room.state.cash[owner.id] == 8_100
    assert room.state.current_player_id == owner.id
    assert room.phase == "playing"
    assert third.id not in room.state.bankrupt_ids


def test_round_limit_uses_net_worth_to_finish_the_game() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1]))
    room = make_room(engine, options={"startingCash": 8_000, "maxRounds": 12})
    first, second = room.players
    room.state.current_player_id = second.id
    room.state.current_round = 12
    room.state.positions[second.id] = 10
    room.state.cash[first.id] = 9_000

    engine.act(room, second, "roll", {})

    assert room.phase == "finished"
    assert room.winner == "assets"
    assert room.winner_player_ids == [first.id]
    assert "12 回合结束" in (room.win_reason or "")


@pytest.mark.parametrize(
    ("start", "event", "expected"),
    [
        (23, None, [23, 0, 1]),      # crossing start, pending purchase
        (16, None, [16, 17, 18, 6]),  # direct transfer to jail
        (0, 2, [0, 1, 2, 3, 4, 5]),   # express train
        (6, 3, [6, 7, 8, 0]),         # chance sends player to start
        (0, 4, [0, 1, 2, 6]),         # chance sends player to jail
    ],
)
def test_last_move_survives_turn_change_for_every_viewer(start, event, expected) -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1], events=[] if event is None else [event]))
    room = make_room(engine)
    first, second = room.players
    assert engine.view(room, first)["lastMove"] is None
    room.state.positions[first.id] = start

    engine.act(room, first, "roll", {})
    if room.state.turn_stage == "await_purchase":
        engine.act(room, first, "buy_property", {})

    assert room.state.current_player_id == second.id
    for viewer in room.players:
        view = engine.view(room, viewer)
        assert view["lastRoll"] is None
        assert view["lastMove"] == {
            "turnNumber": 1, "playerId": first.id, "dice": [1, 1], "path": expected,
        }

    engine.start(room)
    assert engine.view(room, first)["lastMove"] is None


def test_preview_rents_match_every_completed_set_level() -> None:
    engine = MonopolyEngine()
    room = make_room(engine)
    first = room.players[0]
    preview = engine.view(room, first)["board"][1]["setRents"]
    assert preview == [320, 320, 640, 1120]
    room.state.ownership[3] = PropertyOwnership(first.id)
    for houses, rent in enumerate(preview):
        room.state.ownership[1] = PropertyOwnership(first.id, houses=houses)
        assert engine.view(room, first)["board"][1]["rent"] == rent


def prepare(engine, room, player, power, **options):
    payload = {"turnNumber": room.state.turn_number, **options}
    if power == "sell":
        engine.act(room, player, "sell_property", payload)
    else:
        engine.act(room, player, "use_power", {**payload, "power": power})


def test_sailing_uses_normal_route_and_resolves_buy_and_start_bonus_once() -> None:
    engine = MonopolyEngine(FixedRng())
    room = make_room(engine)
    first, second = room.players
    room.state.positions[first.id] = 23
    assert not engine.view(room, second)["legalActions"]["canUsePower"]

    prepare(engine, room, first, "sail", steps=2)
    view = engine.view(room, first)
    assert view["lastMove"] == {
        "turnNumber": 1, "playerId": first.id, "path": [23, 0, 1],
        "dice": [], "sailSteps": 2,
    }
    assert view["lastRoll"] is None
    assert view["players"][0]["cash"] == 9_200
    assert view["players"][0]["tickets"] == 2
    assert view["legalActions"]["canBuy"]
    assert not view["legalActions"]["canUsePower"]
    with pytest.raises(GameRuleError, match="移动前"):
        prepare(engine, room, first, "shield")
    engine.act(room, first, "buy_property", {})
    assert room.state.cash[first.id] == 8_400
    assert room.state.power_used is None
    assert engine.view(room, second)["legalActions"]["canUsePower"]


def test_park_and_chance_replenish_tickets_up_to_cap() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1] * 3, events=[3]))
    room = make_room(engine)
    first, second = room.players
    room.state.positions[first.id] = 10
    engine.act(room, first, "roll", {})
    assert room.state.tickets == {first.id: 3}
    engine.act(room, second, "roll", {})
    assert room.state.positions[second.id] == 0
    assert room.state.tickets[second.id] == 3
    room.state.positions[first.id] = 22
    engine.act(room, first, "roll", {})
    assert room.state.tickets[first.id] == 3
    assert room.state.cash[first.id] == 9_200


def test_swap_does_not_trigger_landing_and_still_requires_a_roll() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1]))
    room = make_room(engine)
    first, second = room.players
    room.state.positions[second.id] = 4
    prepare(engine, room, first, "swap", playerId=second.id)
    assert room.state.positions == {first.id: 4, second.id: 0}
    view = engine.view(room, first)
    assert [p["tickets"] for p in view["players"]] == [1, 2]
    assert all(p["cash"] == 8_000 for p in view["players"])
    assert view["legalActions"]["canRoll"]
    assert not view["legalActions"]["canUsePower"]
    with pytest.raises(GameRuleError, match="已用券"):
        prepare(engine, room, first, "shield")
    engine.act(room, first, "roll", {})
    assert room.state.last_move["path"] == [4, 5, 6]
    assert room.state.current_player_id == second.id


def test_shield_preserves_boost_until_first_actual_rent_payment() -> None:
    engine = MonopolyEngine(FixedRng(dice=[3, 3, 1, 2, 1, 2]))
    room = make_room(engine, count=3)
    owner, shielded, paying = room.players
    room.state.ownership[3] = PropertyOwnership(owner.id)
    assert engine.view(room, owner)["board"][3]["boostRent"] == 300
    prepare(engine, room, owner, "boost", index=3)
    engine.act(room, owner, "roll", {})
    prepare(engine, room, shielded, "shield")
    engine.act(room, shielded, "roll", {})
    assert room.state.cash[shielded.id] == 8_000
    assert room.state.ownership[3].boosted
    assert engine.view(room, paying)["board"][3]["rent"] == 300
    engine.act(room, paying, "roll", {})
    assert room.state.cash[paying.id] == 7_700
    assert room.state.cash[owner.id] == 8_300
    assert engine.view(room, owner)["board"][3]["rent"] == 200
    assert not room.state.ownership[3].boosted


def test_shield_covers_chance_detour_but_not_tax() -> None:
    engine = MonopolyEngine(FixedRng(dice=[1, 1, 2, 2], events=[2]))
    room = make_room(engine)
    first, second = room.players
    room.state.ownership[5] = PropertyOwnership(second.id)
    prepare(engine, room, first, "shield")
    engine.act(room, first, "roll", {})
    assert room.state.positions[first.id] == 5
    assert room.state.cash[first.id] == 8_000
    prepare(engine, room, second, "shield")
    engine.act(room, second, "roll", {})
    assert room.state.cash[second.id] == 7_500


def test_sell_after_using_last_ticket_refunds_upgrades_and_breaks_the_set() -> None:
    engine = MonopolyEngine()
    room = make_room(engine)
    owner = room.players[0]
    room.state.tickets = {owner.id: 1}
    room.state.ownership[1] = PropertyOwnership(owner.id, houses=2, boosted=True)
    room.state.ownership[3] = PropertyOwnership(owner.id)
    prepare(engine, room, owner, "shield")
    before = engine.view(room, owner)
    assert before["legalActions"]["canSell"]
    assert before["board"][1]["salePrice"] == 1_120
    assert before["board"][3]["rent"] == 400
    prepare(engine, room, owner, "sell", index=1)
    after = engine.view(room, owner)
    assert after["players"][0]["cash"] == 9_120
    assert after["players"][0]["netWorth"] == before["players"][0]["netWorth"] - 480
    assert after["players"][0]["tickets"] == 0
    assert after["board"][3]["rent"] == 200
    assert not after["board"][1]["boosted"]
    assert not after["board"][1]["ownerId"]
    assert after["board"][1]["houses"] == 0
    with pytest.raises(GameRuleError, match="自己的地产"):
        prepare(engine, room, owner, "sell", index=1)
    assert room.state.cash[owner.id] == 9_120


def test_invalid_or_stale_actions_never_spend_tickets_or_mutate_property() -> None:
    engine = MonopolyEngine()
    room = make_room(engine, count=4)
    me, other, jailed, departed = room.players
    room.state.positions[jailed.id] = 6
    room.state.jailed_turns[jailed.id] = 1
    room.state.positions[departed.id] = 1
    room.state.bankrupt_ids.append(departed.id)
    room.state.ownership[1] = PropertyOwnership(me.id, boosted=True)
    room.state.ownership[3] = PropertyOwnership(other.id)
    original = engine.view(room, me)
    with pytest.raises(GameRuleError, match="轮到"):
        prepare(engine, room, other, "shield")
    for step in (0, 7, True, None, 2.5, "2"):
        with pytest.raises(GameRuleError):
            prepare(engine, room, me, "sail", steps=step)
    for target in [me.id, other.id, jailed.id, departed.id, "invalid"]:
        with pytest.raises(GameRuleError):
            prepare(engine, room, me, "swap", playerId=target)
    for power in ("sell", "boost"):
        for index in (3, 6, True, "1", [1]):
            with pytest.raises(GameRuleError):
                prepare(engine, room, me, power, index=index)
        with pytest.raises(GameRuleError, match="回合已变化"):
            prepare(engine, room, me, power, index=1, turnNumber=0)
    with pytest.raises(GameRuleError, match="已有"):
        prepare(engine, room, me, "boost", index=1)
    with pytest.raises(GameRuleError, match="未知"):
        prepare(engine, room, me, "invalid")
    assert engine.view(room, me) == original
    room.state.tickets = {me.id: 0}
    with pytest.raises(GameRuleError, match="不足"):
        prepare(engine, room, me, "shield")
    room.state.jailed_turns[me.id] = 1
    assert not engine.view(room, me)["legalActions"]["canSell"]
    with pytest.raises(GameRuleError, match="移动前"):
        prepare(engine, room, me, "sell", index=1)


def test_old_rooms_without_ticket_or_route_fields_can_resume_and_restart() -> None:
    engine = MonopolyEngine()
    room = make_room(engine)
    first = room.players[0]
    lot = PropertyOwnership(first.id)
    room.state.ownership[1] = lot
    del lot.boosted, room.state.tickets, room.state.power_used, room.state.last_move
    view = engine.view(room, first)
    assert view["players"][0]["tickets"] == 2
    assert not view["board"][1]["boosted"]
    prepare(engine, room, first, "boost", index=1)
    assert room.state.tickets[first.id] == 1
    engine.start(room)
    assert engine.view(room, first)["players"][0]["tickets"] == 2
    assert not room.state.ownership
