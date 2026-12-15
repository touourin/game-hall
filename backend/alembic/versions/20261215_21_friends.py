"""Friendships, preferences and ordered direct messages."""

import sqlalchemy as sa
from alembic import op

revision = "20261215_21"
down_revision = "20260816_20"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "friend_preferences",
        sa.Column("account_id", sa.String(length=32), nullable=False),
        sa.Column("allow_requests", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("show_online", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("allow_invites", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("limits", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["users.id"],
            name=op.f("fk_friend_preferences_account_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("account_id", name=op.f("pk_friend_preferences")),
    )
    op.create_table(
        "friendships",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("a", sa.String(length=32), nullable=False),
        sa.Column("b", sa.String(length=32), nullable=False),
        sa.Column("state", sa.String(length=12), nullable=False),
        sa.Column("version", sa.String(length=32), nullable=False),
        sa.Column("requested_by", sa.String(length=32), nullable=True),
        sa.Column("a_blocked", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("b_blocked", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("a_read", sa.Integer(), server_default="0", nullable=False),
        sa.Column("b_read", sa.Integer(), server_default="0", nullable=False),
        sa.Column("a_unread", sa.Integer(), server_default="0", nullable=False),
        sa.Column("b_unread", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_seq", sa.Integer(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("retry_after", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["a"], ["users.id"], name=op.f("fk_friendships_a_users"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["b"], ["users.id"], name=op.f("fk_friendships_b_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_friendships")),
        sa.UniqueConstraint("a", "b", name=op.f("uq_friendships_a")),
    )
    op.create_index("ix_friendships_a_state", "friendships", ["a", "state"], unique=False)
    op.create_index("ix_friendships_b_state", "friendships", ["b", "state"], unique=False)
    op.create_table(
        "direct_messages",
        sa.Column("thread", sa.String(length=32), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("sender", sa.String(length=32), nullable=False),
        sa.Column("client_id", sa.String(length=36), nullable=False),
        sa.Column("body", sa.String(length=500), nullable=False),
        sa.Column("invitation", sa.JSON(none_as_null=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["thread"],
            ["friendships.id"],
            name=op.f("fk_direct_messages_thread_friendships"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("thread", "seq", name=op.f("pk_direct_messages")),
        sa.UniqueConstraint(
            "thread", "sender", "client_id", name=op.f("uq_direct_messages_thread")
        ),
    )


def downgrade() -> None:
    op.drop_table("direct_messages")
    op.drop_table("friendships")
    op.drop_table("friend_preferences")
