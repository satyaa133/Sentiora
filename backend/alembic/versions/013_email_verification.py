"""W8: which accounts must verify their email before signing in (D26)

Revision ID: 013_email_verification
Revises: 012_plan_waitlist
Create Date: 2026-11-29 22:00:00.000000
"""

from collections.abc import Sequence

import alembic.op as op
import sqlalchemy as sa

revision: str = "013_email_verification"
down_revision: str | None = "012_plan_waitlist"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Existing accounts: false. They keep signing in, and aren't called verified.
    op.add_column(
        "users",
        sa.Column(
            "email_verification_required",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "email_verification_required")
