from __future__ import annotations

from pathlib import Path

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    create_engine,
    event,
)
from sqlalchemy.dialects.mysql import DATETIME, MEDIUMBLOB
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool


NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

metadata = MetaData(naming_convention=NAMING_CONVENTION)

users = Table(
    "users",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("username", String(64), nullable=False),
    Column("username_key", String(192), nullable=False, unique=True),
    Column("player_name", String(12), nullable=False),
    Column("player_name_key", String(24), nullable=False, unique=True),
    Column("password_salt", LargeBinary(32), nullable=False),
    Column("password_hash", LargeBinary(64), nullable=False),
    Column(
        "avatar_preset",
        String(32),
        nullable=False,
        server_default="moon-fox",
    ),
    Column("avatar_token", String(48), nullable=True, unique=True),
    Column("avatar_mime", String(32), nullable=True),
    Column(
        "avatar_data",
        LargeBinary().with_variant(MEDIUMBLOB(), "mysql"),
        nullable=True,
    ),
    Column("email", String(254), nullable=True),
    Column("email_key", String(254), nullable=True),
    Column("email_verified_at", DateTime(), nullable=True),
    Column("created_at", DateTime(), nullable=False),
)
Index("ux_users_email_key", users.c.email_key, unique=True)

friend_preferences = Table(
    "friend_preferences", metadata,
    Column("account_id", String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("allow_requests", Boolean, nullable=False, server_default="1"),
    Column("show_online", Boolean, nullable=False, server_default="1"),
    Column("allow_invites", Boolean, nullable=False, server_default="1"),
    Column("limits", JSON, nullable=False, default=dict),
)

# One canonical pair, even when two players send requests at the same time.
friendships = Table(
    "friendships", metadata,
    Column("id", String(32), primary_key=True),
    Column("a", String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("b", String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("state", String(12), nullable=False),
    Column("version", String(32), nullable=False),
    Column("requested_by", String(32)),
    Column("a_blocked", Boolean, nullable=False, server_default="0"),
    Column("b_blocked", Boolean, nullable=False, server_default="0"),
    Column("a_read", Integer, nullable=False, server_default="0"),
    Column("b_read", Integer, nullable=False, server_default="0"),
    Column("a_unread", Integer, nullable=False, server_default="0"),
    Column("b_unread", Integer, nullable=False, server_default="0"),
    Column("last_seq", Integer, nullable=False, server_default="0"),
    Column("updated_at", DateTime, nullable=False),
    Column("retry_after", DateTime),
    UniqueConstraint("a", "b"),
)
Index("ix_friendships_a_state", friendships.c.a, friendships.c.state)
Index("ix_friendships_b_state", friendships.c.b, friendships.c.state)

direct_messages = Table(
    "direct_messages", metadata,
    Column("thread", String(32), ForeignKey("friendships.id", ondelete="CASCADE"), primary_key=True),
    Column("seq", Integer, primary_key=True),
    Column("sender", String(32), nullable=False),
    Column("client_id", String(36), nullable=False),
    Column("body", String(500), nullable=False),
    Column("invitation", JSON(none_as_null=True)),
    Column("sent_at", DateTime, nullable=False),
    UniqueConstraint("thread", "sender", "client_id"),
)

persistent_profiles = Table(
    "persistent_profiles",
    metadata,
    Column("game_key", String(32), primary_key=True),
    Column("account_id", String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("active_space", String(32)),
    Column("version", Integer, nullable=False),
    Column("data", JSON, nullable=False),
)

persistent_spaces = Table(
    "persistent_spaces",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("game_key", String(32), nullable=False),
    Column("owner", String(32), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("name", String(64), nullable=False),
    Column("code", String(6), nullable=False),
    UniqueConstraint("game_key", "code"),
)

persistent_members = Table(
    "persistent_members",
    metadata,
    Column("space_id", String(32), ForeignKey("persistent_spaces.id", ondelete="CASCADE"), primary_key=True),
    Column("account_id", String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("ordinal", Integer, nullable=False),
    UniqueConstraint("space_id", "ordinal"),
    Index("ix_persistent_members_account", "account_id"),
)

account_sessions = Table(
    "account_sessions",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column(
        "account_id",
        String(32),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    ),
    Column("expires_at", DateTime(), nullable=False),
    Column("created_at", DateTime(), nullable=False),
)
Index(
    "ux_account_sessions_account_id",
    account_sessions.c.account_id,
    unique=True,
)

email_verification_challenges = Table(
    "email_verification_challenges",
    metadata,
    Column("id", String(32), primary_key=True),
    Column(
        "account_id",
        String(32),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    ),
    Column("purpose", String(24), nullable=False),
    Column("email", String(254), nullable=False),
    Column("email_key", String(254), nullable=False),
    Column("code_salt", LargeBinary(32), nullable=False),
    Column("code_hash", LargeBinary(64), nullable=False),
    Column("expires_at", DateTime(), nullable=False),
    Column("failed_attempts", Integer(), nullable=False, default=0),
    Column("consumed_at", DateTime(), nullable=True),
    Column("created_at", DateTime(), nullable=False),
)
Index(
    "ix_email_challenges_account_purpose_created",
    email_verification_challenges.c.account_id,
    email_verification_challenges.c.purpose,
    email_verification_challenges.c.created_at,
)
Index(
    "ix_email_challenges_expires_at",
    email_verification_challenges.c.expires_at,
)

registration_email_challenges = Table(
    "registration_email_challenges",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("email", String(254), nullable=False),
    Column("email_key", String(254), nullable=False),
    Column("code_salt", LargeBinary(32), nullable=False),
    Column("code_hash", LargeBinary(64), nullable=False),
    Column("expires_at", DateTime(), nullable=False),
    Column("failed_attempts", Integer(), nullable=False, default=0),
    Column("consumed_at", DateTime(), nullable=True),
    Column("created_at", DateTime(), nullable=False),
)
Index(
    "ix_registration_email_challenges_email_created",
    registration_email_challenges.c.email_key,
    registration_email_challenges.c.created_at,
)
Index(
    "ix_registration_email_challenges_expires_at",
    registration_email_challenges.c.expires_at,
)

email_send_quotas = Table(
    "email_send_quotas",
    metadata,
    Column("scope", String(16), primary_key=True),
    Column("scope_key", String(64), primary_key=True),
    Column("quota_day", Date(), primary_key=True),
    Column("send_count", Integer(), nullable=False, default=0),
    Column("updated_at", DateTime(), nullable=False),
)

games = Table(
    "games",
    metadata,
    Column("key", String(32), primary_key=True),
    Column("name", String(80), nullable=False),
    Column("enabled", Boolean(), nullable=False, default=True),
    Column("created_at", DateTime(), nullable=False),
)

# A cooperative world outlives its room. Either seat may be a temporary
# guest identity, so the two ordered member IDs cannot reference users.
deepwild_saves = Table(
    "deepwild_saves",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("version", Integer, nullable=False),
    Column("member_a", String(32), nullable=False),
    Column("member_b", String(32), nullable=False),
    Column("name_a", String(12), nullable=False),
    Column("name_b", String(12), nullable=False),
    Column("name", String(64), nullable=False),
    Column("day", Integer, nullable=False),
    Column("planet", String(16), nullable=False),
    Column("crew", Integer, nullable=False),
    Column("hard", Boolean, nullable=False),
    Column("updated_at", DateTime().with_variant(DATETIME(fsp=6), "mysql"), nullable=False),
    Column("expires_at", DateTime()),
    Column("packet", LargeBinary().with_variant(MEDIUMBLOB(), "mysql")),
    mysql_charset="utf8mb4",
    mysql_collate="utf8mb4_bin",
)
Index("ix_deepwild_a_updated", deepwild_saves.c.member_a, deepwild_saves.c.updated_at)
Index("ix_deepwild_b_updated", deepwild_saves.c.member_b, deepwild_saves.c.updated_at)
Index("ix_deepwild_expires", deepwild_saves.c.expires_at)

matches = Table(
    "matches",
    metadata,
    Column("id", String(32), primary_key=True),
    Column(
        "game_key",
        String(32),
        ForeignKey("games.key", ondelete="RESTRICT"),
        nullable=False,
    ),
    Column("room_code", String(8), nullable=False),
    Column(
        "mode",
        String(32),
        nullable=False,
        default="standard",
        server_default="standard",
    ),
    Column("player_count", Integer(), nullable=False),
    Column("winner", String(16), nullable=False),
    Column("reason", Text(), nullable=False),
    Column("ranked", Boolean(), nullable=False),
    Column("assassination_hit", Boolean(), nullable=True),
    Column("ending_route", String(32), nullable=True),
    Column("recruitment_hit", Boolean(), nullable=True),
    Column("started_at", DateTime(), nullable=False),
    Column("ended_at", DateTime(), nullable=False),
    Column("details_json", JSON(), nullable=False),
)
Index("ix_matches_game_ended", matches.c.game_key, matches.c.ended_at)
Index(
    "ix_matches_game_mode_ended",
    matches.c.game_key,
    matches.c.mode,
    matches.c.ended_at,
)

match_players = Table(
    "match_players",
    metadata,
    Column(
        "match_id",
        String(32),
        ForeignKey("matches.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "account_id",
        String(32),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column("player_name", String(12), nullable=False),
    Column("seat", Integer(), nullable=False),
    Column("role", String(32), nullable=False),
    Column("alignment", String(16), nullable=False),
    Column("won", Boolean(), nullable=False),
    Column("outcome", String(16), nullable=False),
    Column("is_host", Boolean(), nullable=False),
    Column("score_value", Integer(), nullable=True),
)
Index("ix_match_players_account_match", match_players.c.account_id, match_players.c.match_id)


def normalize_database_url(source: str | Path) -> str:
    value = str(source)
    if value == ":memory:":
        return "sqlite+pysqlite:///:memory:"
    if "://" in value:
        return value
    return f"sqlite+pysqlite:///{Path(value).expanduser().resolve()}"


def build_engine(source: str | Path) -> Engine:
    url = normalize_database_url(source)
    options: dict = {"pool_pre_ping": True}
    if url == "sqlite+pysqlite:///:memory:":
        options.update(
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
    engine = create_engine(url, **options)
    if engine.dialect.name == "sqlite":
        event.listen(engine, "connect", _enable_sqlite_foreign_keys)
    return engine


def _enable_sqlite_foreign_keys(dbapi_connection, _) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.close()
