"""Add account saves and durable community spaces without changing match tables."""

import sqlalchemy as sa
from alembic import op

revision = "20270101_23"
down_revision = "20261219_22"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "persistent_profiles",
        sa.Column("game_key", sa.String(32), primary_key=True),
        sa.Column("account_id", sa.String(32), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("active_space", sa.String(32)),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("data", sa.JSON, nullable=False),
    )

    op.create_table(
        "persistent_spaces",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("game_key", sa.String(32), nullable=False),
        sa.Column("owner", sa.String(32), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("code", sa.String(6), nullable=False),
        sa.UniqueConstraint("game_key", "code"),
    )

    op.create_table(
        "persistent_members",
        sa.Column("space_id", sa.String(32), sa.ForeignKey("persistent_spaces.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("account_id", sa.String(32), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("ordinal", sa.Integer, nullable=False),
        sa.UniqueConstraint("space_id", "ordinal"),
    )
    op.create_index("ix_persistent_members_account", "persistent_members", ["account_id"])


def downgrade() -> None:
    op.drop_table("persistent_members")
    op.drop_table("persistent_spaces")
    op.drop_table("persistent_profiles")
