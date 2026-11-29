"""Queueing account emails (REBUILD_PLAN W3).

The job carries only a user id. The reset token is made inside the job, so a
working link is never stored in Redis, and the address never appears in RQ's
job descriptions.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import BackgroundTasks
from rq import Retry

from app.core.config import get_settings
from app.workers.queue import email_queue

logger = logging.getLogger(__name__)

AccountEmail = Literal[
    "password_reset", "password_changed", "verify_email", "welcome", "waitlist"
]

_JOB = "app.workers.jobs.account_email.send_account_email"
_RETRY_SECONDS = [30, 120, 600]


def queue_account_email(
    kind: AccountEmail, user_id: UUID | None, background: BackgroundTasks
) -> None:
    """Send an email after the response.

    ``user_id`` None (no such account) is queued too, so a request for an unknown
    address does the same work as one for a real account.
    """
    if not get_settings().email_enabled:
        return
    argument = str(user_id) if user_id else None
    try:
        email_queue().enqueue(
            _JOB,
            kind,
            argument,
            description=f"account email: {kind}",
            job_timeout=60,
            result_ttl=0,
            failure_ttl=24 * 3600,
            retry=Retry(max=len(_RETRY_SECONDS), interval=_RETRY_SECONDS),
        )
    except Exception as exc:
        # Redis is down: send from this process once the response is out.
        logger.warning("Could not queue an account email (%s)", type(exc).__name__)
        from app.workers.jobs.account_email import send_account_email_quietly

        background.add_task(send_account_email_quietly, kind, argument)


def send_account_deleted(
    address: str, name: str | None, timezone: str, background: BackgroundTasks
) -> None:
    """Confirm a deletion. The account is gone, so the address is passed in memory
    and sent from this process: it is never put in Redis."""
    if not get_settings().email_enabled:
        return

    def send() -> None:
        from app.services import email_service
        from app.services.email_templates import Recipient, account_deleted_email

        to = Recipient(get_settings().app_base_url, name, timezone)
        try:
            email_service.deliver(address, account_deleted_email(to, datetime.now(UTC)))
        except Exception as exc:
            logger.error("Account email failed (%s)", type(exc).__name__)

    background.add_task(send)
