"""Sending account emails through Resend (REBUILD_PLAN W3).

Nothing here logs an address, a link or the provider's response text: they
would put personal data or a working reset link in the logs.
"""

from __future__ import annotations

import html
import logging
from dataclasses import dataclass

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

RESEND_URL = "https://api.resend.com/emails"
TIMEOUT_SECONDS = 10.0


class EmailTemporaryError(Exception):
    """The provider may accept this email later; the job retries."""


@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str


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


def _layout(heading: str, body: str, button: tuple[str, str] | None = None) -> str:
    action = ""
    if button:
        label, url = button
        safe_url = html.escape(url, quote=True)
        action = (
            f'<p style="margin:28px 0"><a href="{safe_url}" style="background:#FF5A3C;'
            "color:#111111;text-decoration:none;font-weight:600;padding:14px 22px;"
            f'border-radius:12px;display:inline-block">{html.escape(label)}</a></p>'
            '<p style="margin:0 0 20px;color:#5F5F5C;font-size:14px;line-height:1.5">'
            "If the button doesn't work, copy this link into your browser:<br>"
            f'<span style="word-break:break-all">{safe_url}</span></p>'
        )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1"></head>'
        '<body style="margin:0;background:#F4F4F3;padding:32px 16px;color:#111111;'
        "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif\">"
        '<div style="max-width:480px;margin:0 auto;background:#FFFFFF;'
        'border:1px solid #E5E5E2;border-radius:18px;padding:32px">'
        '<p style="margin:0 0 24px;font-weight:700;font-size:20px">sentiora</p>'
        f'<h1 style="margin:0 0 12px;font-size:22px">{html.escape(heading)}</h1>'
        f'<p style="margin:0;font-size:16px;line-height:1.55">{html.escape(body)}</p>'
        f"{action}</div></body></html>"
    )


def verification_email(code: str, minutes: int) -> Email:
    body = (
        f"Enter this code in Sentiora to confirm your email. It works for {minutes} minutes. "
        "We never ask for it anywhere else. If you didn't sign up, ignore this email."
    )
    spaced = html.escape(f"{code[:3]} {code[3:]}")
    # The code isn't in the subject, which shows on locked screens.
    return Email(
        subject="Confirm your email for Sentiora",
        text=f"{code}\n\n{body}\n",
        html=_layout("Confirm your email", body).replace(
            "</div></body>",
            '<p style="margin:28px 0 0;font-size:34px;font-weight:700;letter-spacing:4px">'
            f"{spaced}</p></div></body>",
        ),
    )


def password_reset_email(link: str, minutes: int) -> Email:
    body = (
        "Someone asked to reset the password for this Sentiora account. The link works "
        f"once, for {minutes} minutes. If it wasn't you, ignore this email: your password "
        "stays the same."
    )
    return Email(
        subject="Reset your Sentiora password",
        text=f"{body}\n\n{link}\n",
        html=_layout("Reset your password", body, ("Choose a new password", link)),
    )


def password_changed_email(forgot_link: str) -> Email:
    body = (
        "Your Sentiora password was just changed and every device was signed out. If it "
        "wasn't you, reset it now from the sign-in page."
    )
    return Email(
        subject="Your Sentiora password was changed",
        text=f"{body}\n\n{forgot_link}\n",
        html=_layout("Your password was changed", body, ("Reset my password", forgot_link)),
    )
