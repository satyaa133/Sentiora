"""Account email job (queue ``sentiora.email``, REBUILD_PLAN W3)."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.repositories.plan_waitlist_repository import PlanWaitlistRepository
from app.repositories.user_repository import UserRepository
from app.services import email_service
from app.services.email_templates import (
    Recipient,
    password_changed_email,
    password_reset_email,
    verification_email,
    waitlist_email,
    welcome_email,
)
from app.services.email_verification_service import CODE_SECONDS, create_code, must_verify
from app.services.password_reset_service import RESET_MINUTES, PasswordResetService

logger = logging.getLogger(__name__)


def send_account_email(kind: str, user_id: str | None) -> bool:
    """Send one account email. Raises EmailTemporaryError when a retry may help."""
    if user_id is None:
        return False
    db = SessionLocal()
    try:
        user = UserRepository(db).get_by_id(UUID(user_id))
        if user is None or not user.is_active:
            return False
        address = user.email
        profile = user.profile
        to = Recipient(
            base_url=get_settings().app_base_url,
            name=profile.display_name if profile else None,
            timezone=profile.timezone if profile else "UTC",
        )
        now = datetime.now(UTC)
        if kind == "password_reset":
            token = PasswordResetService(db).create_token(user.id)
            # After "#": browsers never send this part to a server.
            link = to.url(f"/reset-password#token={token}")
            email = password_reset_email(to, link, RESET_MINUTES, now)
        elif kind == "verify_email":
            if not must_verify(user):
                return False
            email = verification_email(to, create_code(user.id), CODE_SECONDS // 60)
        elif kind == "password_changed":
            email = password_changed_email(to, now)
        elif kind == "welcome":
            email = welcome_email(to)
        elif kind == "waitlist":
            choice = PlanWaitlistRepository(db).get(user.id)
            # Only to a proven address: anyone can sign up with someone else's.
            if choice is None or not user.is_email_verified:
                return False
            email = waitlist_email(to, choice.plan.capitalize(), choice.interval)
        else:
            logger.error("Unknown account email kind")
            return False
    finally:
        db.close()
    return email_service.deliver(address, email)


def send_account_email_quietly(kind: str, user_id: str | None) -> None:
    """The same without a queue (Redis down): one try, and no error in the request."""
    try:
        send_account_email(kind, user_id)
    except Exception as exc:
        logger.error("Account email failed (%s)", type(exc).__name__)
