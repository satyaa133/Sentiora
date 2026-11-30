from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Request, status
from sqlalchemy.orm import Session as DBSession

from app.api.deps import get_current_user, get_db
from app.core.rate_limit import limit_waitlist
from app.models.user import User
from app.schemas.envelope import APIResponse, response_meta
from app.schemas.plans import WaitlistChoice
from app.services.account_email_service import queue_account_email
from app.services.plan_service import PlanService

router = APIRouter(prefix="/plans", tags=["Plans"])


@router.post(
    "/waitlist",
    response_model=APIResponse[WaitlistChoice],
    status_code=status.HTTP_200_OK,
    summary="Join the waitlist for a paid plan (joining again updates the choice)",
)
def join_waitlist(
    req: WaitlistChoice,
    request: Request,
    background: BackgroundTasks,
    db: Annotated[DBSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> APIResponse[WaitlistChoice]:
    limit_waitlist(str(current_user.id))
    if PlanService(db).join_waitlist(current_user.id, req):
        queue_account_email("waitlist", current_user.id, background)
    return APIResponse(data=req, meta=response_meta(request))
