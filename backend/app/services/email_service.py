"""Sending account emails through Resend (REBUILD_PLAN W3).

What they say and how they look is in ``email_templates``.

Nothing here logs an address, a link or the provider's response text: they
would put personal data or a working reset link in the logs.
"""

from __future__ import annotations

import logging

import httpx

from app.core.config import get_settings
from app.services.email_templates import SUPPORT_EMAIL, Email

logger = logging.getLogger(__name__)

RESEND_URL = "https://api.resend.com/emails"
TIMEOUT_SECONDS = 10.0


class EmailTemporaryError(Exception):
    """The provider may accept this email later; the job retries."""


def deliver(to: str, email: Email) -> bool:
    """Send one email. False when it can't be sent; raises when a retry may help."""
    settings = get_settings()
    if not settings.email_enabled:
        logger.warning("Email not sent: RESEND_API_KEY and EMAIL_FROM are not both set")
        return False
    try:
        response = httpx.post(
            RESEND_URL,
            headers={"Authorization": f"Bearer {(settings.resend_api_key or '').strip()}"},
            json={
                "from": (settings.email_from or "").strip(),
                "to": [to],
                "reply_to": SUPPORT_EMAIL,
                "subject": email.subject,
                "text": email.text,
                "html": email.html,
            },
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        raise EmailTemporaryError(type(exc).__name__) from None
    if response.status_code == 429 or response.status_code >= 500:
        raise EmailTemporaryError(f"HTTP {response.status_code}")
    if response.status_code >= 400:
        # Wrong key, unverified sender, refused address: retrying can't help.
        logger.error("Email provider refused an email: HTTP %s", response.status_code)
        return False
    logger.info("Account email sent")
    return True
