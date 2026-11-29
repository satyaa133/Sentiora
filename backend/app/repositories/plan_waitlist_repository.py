from datetime import UTC, datetime
from typing import cast
from uuid import UUID, uuid4

from sqlalchemy import literal_column, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session as DBSession

from app.models.plan_waitlist import PlanWaitlist


class PlanWaitlistRepository:
    def __init__(self, db: DBSession) -> None:
        self.db = db

    def get(self, user_id: UUID) -> PlanWaitlist | None:
        return cast(
            PlanWaitlist | None,
            self.db.execute(
                select(PlanWaitlist).where(PlanWaitlist.user_id == user_id)
            ).scalar_one_or_none(),
        )

    def upsert(self, user_id: UUID, plan: str, interval: str) -> bool:
        """Join or change the choice; True only for the request that joined.

        One statement, so a double click can't create two rows or two emails.
        """
        now = datetime.now(UTC)
        joined: bool = self.db.execute(
            insert(PlanWaitlist)
            .values(
                id=uuid4(),
                user_id=user_id,
                plan=plan,
                interval=interval,
                created_at=now,
                updated_at=now,
            )
            .on_conflict_do_update(
                index_elements=[PlanWaitlist.user_id],
                set_={"plan": plan, "interval": interval, "updated_at": now},
            )
            # xmax is 0 for a row this statement inserted.
            .returning(literal_column("(xmax = 0)"))
        ).scalar_one()
        self.db.commit()
        return joined
