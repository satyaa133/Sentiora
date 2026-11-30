"""Every email Sentiora sends, in one branded layout (REBUILD_PLAN D27).

Pure functions: no settings, database or network. Each email has a plain-text
version that says the same thing. Tables and inline styles, because mail apps
ignore stylesheets; no images, trackers or remote content, so nothing is
blocked and opening an email tells nobody anything.
"""

from __future__ import annotations

import html
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Same address as frontend/src/content/company.json (checked by a test).
SUPPORT_EMAIL = "support@sentiora.space"

_CORAL = "#FF5A3C"
_INK = "#111111"
_MUTED = "#5F5F5C"
_FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str


@dataclass(frozen=True)
class Recipient:
    """Who an email is for. ``base_url`` is the web app's public address."""

    base_url: str
    name: str | None = None
    timezone: str = "UTC"

    def url(self, path: str) -> str:
        return f"{self.base_url.strip().rstrip('/')}{path}"


@dataclass(frozen=True)
class _Content:
    subject: str
    # Shown next to the subject in the inbox list.
    preview: str
    heading: str
    paragraphs: list[str]
    button: tuple[str, str] | None = None
    # Printed under the button too: only for links people may need to copy.
    show_link: bool = False
    code: str | None = None
    steps: list[tuple[str, str]] = field(default_factory=list)
    details: list[tuple[str, str]] = field(default_factory=list)
    note: str | None = None
    why: str = "You're getting this because it's about your Sentiora account."


def greeting_name(name: str | None) -> str | None:
    """A first name that is safe to print, or None.

    Anyone can sign up with someone else's address and any "name", so only one
    plain word of letters is used: never a link, a sentence or an offer.
    """
    words = (name or "").split()
    first = words[0] if words else ""
    if not 2 <= len(first) <= 20 or not re.fullmatch(r"[^\W\d_]+(?:['’-][^\W\d_]+)?", first):
        return None
    return first[0].upper() + first[1:]


def local_time(when: datetime, timezone: str) -> str:
    """29 November 2026, 10:59 pm (Asia/Kolkata)"""
    try:
        zone = ZoneInfo(timezone or "UTC")
    except (ZoneInfoNotFoundError, ValueError, OSError):
        zone, timezone = ZoneInfo("UTC"), "UTC"
    moment = when.astimezone(zone)
    hour = moment.hour % 12 or 12
    half = "am" if moment.hour < 12 else "pm"
    return f"{moment.day} {moment:%B %Y}, {hour}:{moment:%M} {half} ({timezone or 'UTC'})"


# ── Layout ──


def _p(text: str, style: str = "") -> str:
    return (
        f'<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:{_INK};{style}">'
        f"{html.escape(text)}</p>"
    )


def _button(label: str, url: str) -> str:
    safe = html.escape(url, quote=True)
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" '
        'style="margin:12px 0 24px"><tr>'
        f'<td bgcolor="{_CORAL}" style="border-radius:12px;background:{_CORAL}">'
        f'<a href="{safe}" style="display:inline-block;padding:14px 24px;font-family:{_FONT};'
        f"font-size:16px;font-weight:700;color:{_INK};text-decoration:none;border-radius:12px"
        f'">{html.escape(label)}</a></td></tr></table>'
    )


def _rows(details: list[tuple[str, str]]) -> str:
    cells = "".join(
        f'<tr><td style="padding:10px 16px;font-size:14px;color:{_MUTED};white-space:nowrap;'
        f'vertical-align:top">{html.escape(label)}</td>'
        f'<td style="padding:10px 16px;font-size:14px;color:{_INK}">{html.escape(value)}</td></tr>'
        for label, value in details
    )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'bgcolor="#F4F4F3" style="margin:4px 0 24px;background:#F4F4F3;border-radius:12px">'
        f"{cells}</table>"
    )


def _steps(steps: list[tuple[str, str]]) -> str:
    items = "".join(
        '<tr><td style="padding:0 12px 18px 0;vertical-align:top">'
        f'<div style="width:28px;height:28px;border-radius:14px;background:{_CORAL};'
        f"color:{_INK};font-size:14px;font-weight:700;line-height:28px;text-align:center"
        f'">{number}</div></td>'
        f'<td style="padding:0 0 18px;font-size:16px;line-height:1.5;color:{_INK}">'
        f"<strong>{html.escape(title)}</strong><br>"
        f'<span style="color:{_MUTED}">{html.escape(body)}</span></td></tr>'
        for number, (title, body) in enumerate(steps, start=1)
    )
    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" '
        f'style="margin:8px 0 12px">{items}</table>'
    )


def _code(code: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'style="margin:8px 0 24px"><tr>'
        '<td align="center" bgcolor="#F4F4F3" style="padding:22px 12px;background:#F4F4F3;'
        f"border-radius:14px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:36px;"
        f'font-weight:700;letter-spacing:6px;color:{_INK}">'
        f"{html.escape(f'{code[:3]} {code[3:]}')}</td></tr></table>"
    )


def _wordmark() -> str:
    # Text, not an image: it can't be blocked. The dot is the logo's coral dot.
    return (
        f'<span style="font-family:{_FONT};font-size:24px;font-weight:800;'
        f'letter-spacing:-1px;color:{_INK}">sentiora</span>'
        f'<span style="color:{_CORAL};font-size:24px;font-weight:800">.</span>'
    )


def _render(to: Recipient, content: _Content) -> Email:
    name = greeting_name(to.name)
    hello = f"Hi {name}," if name else "Hi,"

    # ── HTML ──
    body = [_p(hello)]
    body += [_p(paragraph) for paragraph in content.paragraphs]
    if content.code:
        body.append(_code(content.code))
    if content.steps:
        body.append(_steps(content.steps))
    if content.details:
        body.append(_rows(content.details))
    if content.button:
        body.append(_button(*content.button))
        if content.show_link:
            link = html.escape(content.button[1], quote=True)
            body.append(
                f'<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:{_MUTED}">'
                "If the button doesn't work, copy this link into your browser:<br>"
                f'<a href="{link}" style="color:{_MUTED};word-break:break-all">{link}</a></p>'
            )
    if content.note:
        body.append(
            f'<p style="margin:8px 0 0;padding:16px 0 0;border-top:1px solid #E5E5E2;'
            f'font-size:14px;line-height:1.55;color:{_MUTED}">{html.escape(content.note)}</p>'
        )
    footer_links = " &nbsp;·&nbsp; ".join(
        f'<a href="{html.escape(to.url(path), quote=True)}" style="color:{_MUTED}">{label}</a>'
        for label, path in (
            ("Privacy", "/privacy-policy"),
            ("Terms", "/terms"),
            ("Contact", "/contact"),
        )
    )
    # Spaces after the preview stop mail apps adding body text to it.
    filler = "&#8203;&nbsp;" * 40
    page = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" '
        f'content="light"><title>{html.escape(content.subject)}</title></head>'
        f'<body style="margin:0;padding:0;background:#EBEBE8;font-family:{_FONT}">'
        '<div style="display:none;max-height:0;overflow:hidden;opacity:0">'
        f"{html.escape(content.preview)}{filler}</div>"
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'bgcolor="#EBEBE8" style="background:#EBEBE8"><tr>'
        '<td align="center" style="padding:32px 16px">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'style="max-width:520px">'
        f'<tr><td style="padding:0 8px 20px">{_wordmark()}</td></tr>'
        '<tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:20px;'
        f'border-top:4px solid {_CORAL};padding:36px 32px;font-family:{_FONT}">'
        f'<h1 style="margin:0 0 20px;font-size:26px;line-height:1.2;letter-spacing:-0.5px;'
        f'color:{_INK}">{html.escape(content.heading)}</h1>'
        f"{''.join(body)}</td></tr>"
        f'<tr><td style="padding:24px 8px 0;font-family:{_FONT};font-size:13px;line-height:1.6;'
        f'color:{_MUTED}">'
        "Questions? Write to "
        f'<a href="mailto:{SUPPORT_EMAIL}" style="color:{_MUTED}">{SUPPORT_EMAIL}</a>.<br>'
        f"{html.escape(content.why)}<br><br>{footer_links}<br>"
        "Sentiora · A private memory for what you read."
        "</td></tr></table></td></tr></table></body></html>"
    )

    # ── Plain text ──
    lines = [hello, "", *(line for p in content.paragraphs for line in (p, ""))]
    if content.code:
        lines += [content.code, ""]
    for number, (title, step) in enumerate(content.steps, start=1):
        lines += [f"{number}. {title}: {step}"]
    if content.steps:
        lines.append("")
    lines += [f"{label}: {value}" for label, value in content.details]
    if content.details:
        lines.append("")
    if content.button:
        lines += [f"{content.button[0]}: {content.button[1]}", ""]
    if content.note:
        lines += [content.note, ""]
    lines += [
        "--",
        f"Questions? Write to {SUPPORT_EMAIL}.",
        content.why,
        "Sentiora: a private memory for what you read.",
        "",
    ]
    return Email(subject=content.subject, text="\n".join(lines), html=page)


# ── The emails ──


def verification_email(to: Recipient, code: str, minutes: int) -> Email:
    # The code isn't in the subject or preview, which show on locked screens.
    return _render(
        to,
        _Content(
            subject="Confirm your email for Sentiora",
            preview=f"Your code is inside. It works for {minutes} minutes.",
            heading="Confirm your email",
            paragraphs=["Enter this code in Sentiora to finish signing up:"],
            code=code,
            note=(
                f"The code works for {minutes} minutes. We never ask for it by phone, chat or "
                "email, so don't share it. If you didn't sign up, ignore this email: nothing "
                "happens without the code."
            ),
            why="You're getting this because someone signed up to Sentiora with this address.",
        ),
    )


def welcome_email(to: Recipient) -> Email:
    return _render(
        to,
        _Content(
            subject="Welcome to Sentiora",
            preview="Your memory is ready. Here's how to start.",
            heading="Your memory is ready.",
            paragraphs=[
                "Your email is confirmed and your account is open. Three things to try first:"
            ],
            steps=[
                ("Save something", "Add a note, upload a PDF, or save a page with the extension."),
                ("Find it again", "Search by what it said, even if you forgot the title."),
                ("Ask a question", "Get an answer that links back to what you saved."),
            ],
            button=("Open Sentiora", to.url("/dashboard")),
            note=(
                "You choose what is saved: nothing is saved on its own. You can export your "
                "saves or delete your account at any time."
            ),
        ),
    )


def password_reset_email(to: Recipient, link: str, minutes: int, when: datetime) -> Email:
    return _render(
        to,
        _Content(
            subject="Reset your Sentiora password",
            preview=f"Use the link inside within {minutes} minutes.",
            heading="Reset your password",
            paragraphs=[
                "We got a request to reset your Sentiora password. Choose a new one here:"
            ],
            button=("Choose a new password", link),
            show_link=True,
            details=[
                ("Requested", local_time(when, to.timezone)),
                ("Link works", f"Once, for {minutes} minutes"),
            ],
            note=(
                "Didn't ask for this? Ignore this email and your password stays the same. Don't "
                "forward it: anyone with the link could set a new password."
            ),
        ),
    )


def password_changed_email(to: Recipient, when: datetime) -> Email:
    return _render(
        to,
        _Content(
            subject="Your Sentiora password was changed",
            preview="If this was you, there's nothing to do.",
            heading="Your password was changed",
            paragraphs=[
                "Your Sentiora password was just changed. If this was you, there's nothing to "
                "do: sign in with the new one."
            ],
            details=[
                ("Changed", local_time(when, to.timezone)),
                ("Devices", "Every device is being signed out"),
            ],
            button=("This wasn't me", to.url("/forgot-password")),
            note=(
                f"If it wasn't you, reset your password now and write to {SUPPORT_EMAIL}."
            ),
        ),
    )


def waitlist_email(to: Recipient, plan: str, interval: str) -> Email:
    return _render(
        to,
        _Content(
            subject=f"You're on the Sentiora {plan} waitlist",
            preview="We'll write when paid plans start. Nothing is charged.",
            heading="You're on the list",
            paragraphs=[
                f"Thanks for choosing Sentiora {plan}. We'll write to you when paid plans start, "
                "and you can decide then."
            ],
            details=[
                ("Plan", plan),
                ("Billing", interval.capitalize()),
                ("Charged today", "Nothing"),
            ],
            button=("See the plans", to.url("/pricing")),
            note=(
                "Prices are in beta and may change before billing starts. To change your choice, "
                "pick another plan on the pricing page."
            ),
            why="You're getting this because you joined the waitlist for a paid plan.",
        ),
    )


def account_deleted_email(to: Recipient, when: datetime) -> Email:
    return _render(
        to,
        _Content(
            subject="Your Sentiora account was deleted",
            preview="Your saves and account are erased.",
            heading="Your account was deleted",
            paragraphs=[
                "Your Sentiora account and everything saved in it have been erased from our "
                "database. Copies in backups go when those backups expire."
            ],
            details=[("Deleted", local_time(when, to.timezone))],
            note=(
                "This can't be undone. If you didn't do this, write to "
                f"{SUPPORT_EMAIL} straight away. This is the last email about this account."
            ),
            why="You're getting this because a Sentiora account with this address was deleted.",
        ),
    )


def all_previews(base_url: str) -> dict[str, Email]:
    """Every email with sample data, for ``scripts.preview_emails``."""
    to = Recipient(base_url=base_url, name="Ada Lovelace", timezone="Asia/Kolkata")
    when = datetime(2026, 11, 29, 17, 29, tzinfo=UTC)
    return {
        "1-confirm-email": verification_email(to, "482913", 10),
        "2-welcome": welcome_email(to),
        "3-reset-password": password_reset_email(
            to, to.url("/reset-password#token=sample-link-not-real"), 30, when
        ),
        "4-password-changed": password_changed_email(to, when),
        "5-waitlist": waitlist_email(to, "Plus", "yearly"),
        "6-account-deleted": account_deleted_email(to, when),
    }
