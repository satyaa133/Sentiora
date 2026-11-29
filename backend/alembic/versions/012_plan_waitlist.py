"""W5 waitlist for paid plans (one row per user)

Revision ID: 012_plan_waitlist
Revises: 011_password_reset
Create Date: 2026-11-29 20:00:00.000000
"""

from collections.abc import Sequence

import alembic.op as op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "012_plan_waitlist"
down_revision: str | None = "011_password_reset"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "plan_waitlist",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("plan", sa.String(16), nullable=False),
        sa.Column("interval", sa.String(16), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("plan IN ('student', 'plus', 'pro')", name="ck_plan_waitlist_plan"),
        sa.CheckConstraint(
            "interval IN ('monthly', 'yearly')", name="ck_plan_waitlist_interval"
        ),
    )
    op.create_index("ix_plan_waitlist_user_id", "plan_waitlist", ["user_id"], unique=True)


def downgrade() -> None:
    op.drop_table("plan_waitlist")
