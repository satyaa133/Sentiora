from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session as DBSession

from app.models.plan_waitlist import PlanWaitlist


class PlanWaitlistRepository:
    def __init__(self, db: DBSession) -> None:
        self.db = db

    def upsert(self, user_id: UUID, plan: str, interval: str) -> None:
        """One statement, so a double click can't create two rows."""
        now = datetime.now(UTC)
        self.db.execute(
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
        )
        self.db.commit()
