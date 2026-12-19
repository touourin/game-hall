"""Persist cooperative Deepwild colonies independently of temporary rooms."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mysql import DATETIME, MEDIUMBLOB

revision = "20261219_22"
down_revision = "20261215_21"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "deepwild_saves",
        sa.Column("id", sa.String(32), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("member_a", sa.String(32), nullable=False),
        sa.Column("member_b", sa.String(32), nullable=False),
        sa.Column("name_a", sa.String(12), nullable=False),
        sa.Column("name_b", sa.String(12), nullable=False),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("day", sa.Integer(), nullable=False),
        sa.Column("planet", sa.String(16), nullable=False),
        sa.Column("crew", sa.Integer(), nullable=False),
        sa.Column("hard", sa.Boolean(), nullable=False),
        sa.Column("updated_at", sa.DateTime().with_variant(DATETIME(fsp=6), "mysql"), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=True),
        sa.Column("packet", sa.LargeBinary().with_variant(MEDIUMBLOB(), "mysql"), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_deepwild_saves")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_bin",
    )
    op.create_index("ix_deepwild_a_updated", "deepwild_saves", ["member_a", "updated_at"])
    op.create_index("ix_deepwild_b_updated", "deepwild_saves", ["member_b", "updated_at"])
    op.create_index("ix_deepwild_expires", "deepwild_saves", ["expires_at"])


def downgrade() -> None:
    op.drop_table("deepwild_saves")
