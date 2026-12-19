import base64
import gzip
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.dialects import mysql
from sqlalchemy.schema import CreateTable

from backend.app.access import access_token
from backend.app.accounts import AccountStore, account_store
from backend.app.database import deepwild_saves
from backend.app.games.deepwild import saves
from backend.app.games.deepwild.saves import DeepwildSaves, SaveConflict
from backend.app.guests import issue_guest_session
from backend.app.main import api


FIRST = "a" * 32
SECOND = "b" * 32
PAIR = ["PlayerA", "PlayerB"]


@pytest.fixture
def store(tmp_path):
    accounts = AccountStore(tmp_path / "hall.sqlite")
    accounts.initialize()
    try:
        yield DeepwildSaves(accounts.engine)
    finally:
        accounts.dispose()


def write(store, **overrides):
    data = dict(
        save_id=FIRST, version=0, members=PAIR, names=["北辰", "鹿角"],
        name="一起造的温室", packet="checkpoint", day=4, planet="rust", crew=6, hard=False,
    )
    return store.write(**{**data, **overrides})


def test_http_list_is_private_and_only_exposes_metadata(tmp_path, monkeypatch):
    monkeypatch.setenv("GAME_HALL_SIGNING_SECRET", "local-test-only")
    monkeypatch.setenv("GAME_HALL_DB_PATH", str(tmp_path / "guest.sqlite"))
    monkeypatch.delenv("DATABASE_URL", raising=False)
    first, token = issue_guest_session("北辰")
    _, other = issue_guest_session("北辰")
    path = "/api/deepwild/saves"
    access = {"X-Game-Hall-Access": access_token()}
    with TestClient(api) as client:
        write(DeepwildSaves(account_store().engine), members=[first.id, "player"])
        assert client.get(path, headers=access).status_code == 401
        headers = {**access, "Authorization": f"Bearer {other}"}
        assert client.get(path, headers=headers).json()["saves"] == []
        headers["Authorization"] = f"Bearer {token}"
        response = client.get(path, headers=headers)
        assert response.headers["Cache-Control"] == "private, no-store"
        item, = response.json()["saves"]
        assert item["partner"] == "鹿角" and item["guest"]
        assert "packet" not in item and first.id not in response.text


def test_large_checkpoint_survives_restart_and_is_private_to_either_seat(store, tmp_path):
    # A mature multi-planet map can exceed MySQL's standard 64 KiB BLOB.
    packet = base64.b64encode(gzip.compress(os.urandom(100_000))).decode("ascii")
    assert write(store, packet=packet) == 1
    store.engine.dispose()
    another = AccountStore(tmp_path / "hall.sqlite")
    another.initialize()
    try:
        reopened = DeepwildSaves(another.engine)
        first = reopened.get(FIRST, PAIR[0])
        assert first == reopened.get(FIRST, PAIR[1])
        assert first["members"] == PAIR
        assert first["names"] == ["北辰", "鹿角"]
        assert first["packet"] == packet
        assert datetime.fromisoformat(first["updatedAt"]).tzinfo == timezone.utc
        summary = {
            "id": FIRST, "version": 1, "name": "一起造的温室", "day": 4,
            "planet": "rust", "crew": 6, "hard": False, "guest": False,
            "updatedAt": first["updatedAt"],
        }
        assert reopened.list_for(PAIR[0]) == [{**summary, "partner": "鹿角"}]
        assert reopened.list_for(PAIR[1]) == [{**summary, "partner": "北辰"}]
        for visitor in ("playera", "third", "", "北辰"):
            assert reopened.get(FIRST, visitor) is None
            assert reopened.list_for(visitor) == []
    finally:
        another.dispose()


def test_multiple_worlds_are_independent_and_sorted_by_last_save(store, monkeypatch):
    now = datetime(2026, 12, 19)
    monkeypatch.setattr(saves, "_now", lambda: now)
    write(store)
    now += timedelta(seconds=1)
    write(store, save_id=SECOND, hard=True, name="第二次远征")
    assert [item["id"] for item in store.list_for(PAIR[0])] == [SECOND, FIRST]
    now += timedelta(days=90)
    assert write(store, version=1, planet="frost", packet="new", day=12) == 2
    assert [item["id"] for item in store.list_for(PAIR[1])] == [FIRST, SECOND]
    assert store.get(FIRST, PAIR[0])["planet"] == "frost"
    assert store.get(SECOND, PAIR[0])["day"] == 4


def test_late_writes_and_reordered_members_cannot_replace_existing_state(store):
    write(store)
    for version, members in (
        (0, PAIR), (1, PAIR[::-1]), (1, ["PlayerA", "third"]),
        (1, ["third", "PlayerB"]), (1, ["PlayerA", "PlayerA"]), (2, PAIR),
    ):
        with pytest.raises(SaveConflict):
            write(store, version=version, members=members, packet="stale")
    assert store.get(FIRST, PAIR[1])["packet"] == "checkpoint"


def test_concurrent_writers_cannot_commit_the_same_version(store):
    write(store)

    def attempt(value):
        try:
            assert write(store, version=1, packet=value) == 2
            return value
        except SaveConflict:
            return None

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(attempt, ["north", "south"]))
    assert results.count(None) == 1
    assert store.get(FIRST, PAIR[0])["packet"] == next(v for v in results if v)


def test_hard_defeat_cannot_be_undone_by_replaying_a_stale_snapshot(store):
    write(store, hard=True)
    for version, members in ((2, PAIR), (1, PAIR[::-1]), (1, ["other", "PlayerB"])):
        with pytest.raises(SaveConflict):
            store.retire(FIRST, version, members)
    assert store.get(FIRST, PAIR[0]) is not None
    store.retire(FIRST, 1, PAIR)
    for account in PAIR:
        assert store.list_for(account) == []
        assert store.get(FIRST, account) is None
    for version in (0, 1, 2):
        with pytest.raises(SaveConflict):
            write(store, version=version)


def test_only_guest_checkpoints_expire_after_seven_days_without_updates(store, monkeypatch):
    now = datetime(2026, 12, 19)
    monkeypatch.setattr(saves, "_now", lambda: now)
    pair = ["guest:feed", "PlayerB"]
    write(store, members=pair)
    now += timedelta(days=6)
    assert write(store, members=pair, version=1) == 2
    now += timedelta(days=6)
    assert store.list_for("PlayerB")[0]["guest"] is True
    assert store.get(FIRST, "guest:feed")["version"] == 2
    now += timedelta(days=1)
    assert store.get(FIRST, "guest:feed") is None
    assert store.list_for("PlayerB") == []
    with pytest.raises(SaveConflict):
        write(store, members=pair, version=2)
    write(store, save_id=SECOND)
    with store.engine.connect() as conn:
        assert conn.scalars(select(deepwild_saves.c.id)).all() == [SECOND]


def test_mysql_column_types_use_large_packets_and_case_sensitive_members():
    ddl = str(CreateTable(deepwild_saves).compile(dialect=mysql.dialect()))
    assert "MEDIUMBLOB" in ddl
    assert "utf8mb4_bin" in ddl
