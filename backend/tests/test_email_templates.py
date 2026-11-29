"""What Sentiora's emails say, and who gets them (REBUILD_PLAN D27)."""

import json
import re
import uuid
from datetime import UTC, datetime
from pathlib import Path

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.redis_client import shared_redis
from app.main import app
from app.services import email_service
from app.services import email_templates as t
from app.services.email_templates import SUPPORT_EMAIL, Email, Recipient

client = TestClient(app)
PASSWORD = "TemplatePassword123!"
ROOT = Path(__file__).resolve().parents[2]
PREVIEWS = t.all_previews("https://sentiora.space/")
WHEN = datetime(2026, 11, 29, 17, 29, tzinfo=UTC)


@pytest.mark.parametrize("name", PREVIEWS)
def test_every_email_is_complete_and_private(name: str) -> None:
    email = PREVIEWS[name]
    assert 10 < len(email.subject) < 60
    assert "Hi Ada," in email.html and "Hi Ada," in email.text
    assert SUPPORT_EMAIL in email.html and SUPPORT_EMAIL in email.text
    # Nothing remote: no images, pixels, fonts, scripts or stylesheets.
    assert not re.search(r"<img|<script|<link|@import|url\(|background=", email.html, re.I)
    # Only our own links.
    for href in re.findall(r'href="([^"]+)"', email.html):
        assert href.startswith(("https://sentiora.space/", f"mailto:{SUPPORT_EMAIL}")), href
    assert "https://sentiora.space//" not in email.html
    assert "<" not in email.text
    assert 'lang="en"' in email.html and "<title>" in email.html
    assert "!" not in re.sub(r"<!doctype html>", "", email.html)  # DESIGN.md: no hype


def test_the_code_and_link_stay_out_of_lock_screens() -> None:
    to = Recipient("https://sentiora.space", "Ada")
    code = t.verification_email(to, "482913", 10)
    hidden = re.search(r"display:none[^>]*>(.*?)</div>", code.html, re.S).group(1)
    for part in (code.subject, hidden):
        assert "482913" not in part and "482 913" not in part
    reset = t.password_reset_email(to, "https://sentiora.space/r#token=abc", 30, WHEN)
    hidden = re.search(r"display:none[^>]*>(.*?)</div>", reset.html, re.S).group(1)
    assert "abc" not in reset.subject and "token" not in hidden


@pytest.mark.parametrize(
    "name,shown",
    [
        ("Ada Lovelace", "Ada"),
        ("vansh", "Vansh"),
        ("Zoë", "Zoë"),
        ("वंश", None),  # combining marks: better no name than a broken one
        ("O'Brien", "O'Brien"),
        ("Jean-Luc Picard", "Jean-Luc"),
        ("http://evil.com", None),
        ("evil.com", None),
        ("www.evil.com/win", None),
        ("<script>alert(1)</script>", None),
        ("You've_won", None),
        ("₹5000", None),
        ("WinMoneyNowAtOurGreatSite", None),
        ("a", None),
        ("", None),
        (None, None),
        ("Ada\r\nBcc: x@y.z", "Ada"),
    ],
)
def test_only_a_plain_first_name_is_printed(name: str | None, shown: str | None) -> None:
    assert t.greeting_name(name) == shown


def test_a_hostile_name_or_link_never_reaches_the_page() -> None:
    to = Recipient("https://sentiora.space", "<b>Click</b> http://evil.com")
    email = t.password_reset_email(to, 'https://x/"><script>', 30, WHEN)
    assert "<script>" not in email.html and "evil.com" not in email.html + email.text
    assert "Hi," in email.text


@pytest.mark.parametrize(
    "zone,expected",
    [
        ("Asia/Kolkata", "29 November 2026, 10:59 pm (Asia/Kolkata)"),
        ("UTC", "29 November 2026, 5:29 pm (UTC)"),
        ("Pacific/Auckland", "30 November 2026, 6:29 am (Pacific/Auckland)"),
        ("Mars/Olympus", "29 November 2026, 5:29 pm (UTC)"),
        ("", "29 November 2026, 5:29 pm (UTC)"),
    ],
)
def test_times_are_the_readers_own(zone: str, expected: str) -> None:
    assert t.local_time(WHEN, zone) == expected


def test_the_support_address_matches_the_website() -> None:
    company = json.loads((ROOT / "frontend/src/content/company.json").read_text(encoding="utf8"))
    assert company["supportEmail"] == SUPPORT_EMAIL


def test_waitlist_names_match_the_pricing_page() -> None:
    plans = (ROOT / "frontend/src/content/plans.ts").read_text(encoding="utf8")
    for plan in ("student", "plus", "pro"):
        assert f'name: "{plan.capitalize()}"' in plans


# ── When they are sent ──


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, Email]]:
    sent: list[tuple[str, Email]] = []
    shared_redis.use(fakeredis.FakeRedis())
    settings = get_settings()
    monkeypatch.setattr(settings, "resend_api_key", "re_test")
    monkeypatch.setattr(settings, "email_from", "Sentiora <support@sentiora.space>")
    monkeypatch.setattr(
        email_service, "deliver", lambda to, email: bool(sent.append((to, email)) or True)
    )
    return sent


def _account(name: str = "Ada Lovelace") -> tuple[str, dict[str, str]]:
    email = f"mail_{uuid.uuid4().hex[:12]}@example.com"
    client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "full_name": name,
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )
    login = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    token = login.json().get("data", {}).get("access_token", "")
    return email, {"Authorization": f"Bearer {token}"}


def _subjects(outbox: list[tuple[str, Email]], address: str) -> list[str]:
    return [email.subject for to, email in outbox if to == address]


def _mark_verified(address: str) -> None:
    db = SessionLocal()
    db.execute(text("UPDATE users SET is_email_verified=true WHERE email=:e"), {"e": address})
    db.commit()
    db.close()


def test_sign_up_without_verification_sends_nothing(outbox) -> None:
    address, _ = _account()
    assert _subjects(outbox, address) == []


def test_welcome_comes_once_after_the_code(outbox, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "require_email_verification", True)
    address, _ = _account()
    assert _subjects(outbox, address) == ["Confirm your email for Sentiora"]
    code = re.search(r"^(\d{6})$", outbox[-1][1].text, re.M).group(1)
    body = {"email": address, "code": code}
    assert client.post("/api/v1/auth/verify-email", json=body).status_code == 200
    assert client.post("/api/v1/auth/verify-email", json=body).status_code == 400
    assert _subjects(outbox, address) == ["Confirm your email for Sentiora", "Welcome to Sentiora"]
    assert "Hi Ada," in outbox[-1][1].text


def test_changing_the_password_in_settings_sends_a_notice(outbox) -> None:
    address, headers = _account()
    client.patch(
        "/api/v1/users/me/profile", json={"timezone": "Asia/Kolkata"}, headers=headers
    )
    wrong = {"current_password": "NotThePassword1", "new_password": "AnotherPassword456!"}
    assert client.put("/api/v1/auth/change-password", json=wrong, headers=headers).status_code == 401
    assert _subjects(outbox, address) == []
    right = {**wrong, "current_password": PASSWORD}
    assert client.put("/api/v1/auth/change-password", json=right, headers=headers).status_code == 200
    assert _subjects(outbox, address) == ["Your Sentiora password was changed"]
    assert "(Asia/Kolkata)" in outbox[-1][1].text


def test_waitlist_email_once_and_only_to_a_proven_address(outbox) -> None:
    address, headers = _account()
    join = {"plan": "plus", "interval": "yearly"}
    assert client.post("/api/v1/plans/waitlist", json=join, headers=headers).status_code == 200
    assert _subjects(outbox, address) == []  # unproven: could be someone else's address

    other, other_headers = _account()
    _mark_verified(other)
    for choice in (join, {"plan": "pro", "interval": "monthly"}, join):
        client.post("/api/v1/plans/waitlist", json=choice, headers=other_headers)
    assert _subjects(outbox, other) == ["You're on the Sentiora Plus waitlist"]
    assert "Billing: Yearly" in outbox[-1][1].text


def test_deleting_the_account_is_confirmed_after_it_happened(outbox) -> None:
    address, headers = _account()

    def delete(password: str) -> int:
        return client.request(
            "DELETE", "/api/v1/users/me", json={"password": password}, headers=headers
        ).status_code

    assert delete("NotThePassword1") == 401
    assert _subjects(outbox, address) == []
    assert delete(PASSWORD) == 200
    assert _subjects(outbox, address) == ["Your Sentiora account was deleted"]


def test_a_failed_email_never_fails_the_request(outbox, monkeypatch: pytest.MonkeyPatch) -> None:
    def broken(*_: object) -> bool:
        raise email_service.EmailTemporaryError("HTTP 503")

    monkeypatch.setattr(email_service, "deliver", broken)
    _, headers = _account()
    resp = client.request(
        "DELETE", "/api/v1/users/me", json={"password": PASSWORD}, headers=headers
    )
    assert resp.status_code == 200


def test_nothing_is_queued_when_email_is_off(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        email_service, "deliver", lambda *_: pytest.fail("email is off")
    )
    _, headers = _account()
    resp = client.request(
        "DELETE", "/api/v1/users/me", json={"password": PASSWORD}, headers=headers
    )
    assert resp.status_code == 200
