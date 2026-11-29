"""Plans (REBUILD_PLAN W5): only the waitlist until L1 adds billing."""

from uuid import UUID

from sqlalchemy.orm import Session as DBSession

from app.repositories.plan_waitlist_repository import PlanWaitlistRepository
from app.schemas.plans import WaitlistChoice


class PlanService:
    def __init__(self, db: DBSession) -> None:
        self.waitlist = PlanWaitlistRepository(db)

    def join_waitlist(self, user_id: UUID, choice: WaitlistChoice) -> bool:
        """Save the choice; True when the user has just joined."""
        return self.waitlist.upsert(user_id, choice.plan, choice.interval)
