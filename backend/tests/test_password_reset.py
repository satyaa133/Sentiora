"""Forgotten passwords and account emails (REBUILD_PLAN W3)."""

import logging
import re
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import Settings, get_settings
from app.core.db import SessionLocal
from app.main import app
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.services import account_email_service, email_service
from app.services.email_service import Email, EmailTemporaryError
from app.workers.jobs.account_email import send_account_email

client = TestClient(app)
PASSWORD = "FirstPassword123!"
NEW_PASSWORD = "SecondPassword456!"


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, Email]]:
    """Email on, with a fake sender that keeps what would have been sent."""
    sent: list[tuple[str, Email]] = []
    settings = get_settings()
    monkeypatch.setattr(settings, "resend_api_key", "re_test")
    monkeypatch.setattr(settings, "email_from", "Sentiora <no-reply@example.com>")
    monkeypatch.setattr(settings, "app_base_url", "https://app.example.com/")
    monkeypatch.setattr(
        email_service, "deliver", lambda to, email: bool(sent.append((to, email)) or True)
    )
    return sent


def _email() -> str:
    return f"w3_{uuid.uuid4().hex[:12]}@example.com"


def _register(email: str) -> None:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "full_name": "Ada Lovelace",
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )
    assert resp.status_code == 201


def _login(email: str, password: str):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def _forgot(email: str):
    return client.post("/api/v1/auth/forgot-password", json={"email": email})


def _reset(token: str, password: str = NEW_PASSWORD):
    return client.post(
        "/api/v1/auth/reset-password", json={"reset_token": token, "new_password": password}
    )


def _token(email: Email) -> str:
    match = re.search(r"https://app\.example\.com/reset-password#token=([\w-]+)", email.text)
    assert match, email.text
    return match.group(1)


def _token_for(address: str, outbox: list[tuple[str, Email]]) -> str:
    assert _forgot(address).status_code == 202
    to, email = outbox[-1]
    assert to == address
    return _token(email)


def _rows(address: str) -> list[PasswordResetToken]:
    db = SessionLocal()
    try:
        return list(
            db.execute(
                select(PasswordResetToken).join(User, User.id == PasswordResetToken.user_id)
                .where(User.email == address)
            ).scalars()
        )
    finally:
        db.close()


def test_reset_sets_the_password_and_ends_every_session(outbox) -> None:
    address = _email()
    _register(address)
    old_session = _login(address, PASSWORD).json()["data"]["refresh_token"]
    token = _token_for(address, outbox)

    assert _reset(token).status_code == 200
    assert _login(address, PASSWORD).status_code == 401
    assert _login(address, NEW_PASSWORD).status_code == 200
    refresh = client.post("/api/v1/auth/refresh-token", json={"refresh_token": old_session})
    assert refresh.status_code == 401
    assert [email.subject for _, email in outbox] == [
        "Reset your Sentiora password",
        "Your Sentiora password was changed",
    ]
    # The confirmation carries no token.
    assert "token=" not in outbox[-1][1].text + outbox[-1][1].html


def test_a_link_works_once(outbox) -> None:
    address = _email()
    _register(address)
    token = _token_for(address, outbox)
    assert _reset(token).status_code == 200
    again = _reset(token, "ThirdPassword789!")
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "AUTH_RESET_TOKEN_INVALID"
    assert _login(address, NEW_PASSWORD).status_code == 200


def test_a_new_link_cancels_the_old_one(outbox) -> None:
    address = _email()
    _register(address)
    first = _token_for(address, outbox)
    second = _token_for(address, outbox)
    assert first != second
    assert _reset(first).status_code == 400
    assert _reset(second).status_code == 200


def test_an_expired_link_is_refused(outbox) -> None:
    address = _email()
    _register(address)
    token = _token_for(address, outbox)
    db = SessionLocal()
    row = db.execute(
        select(PasswordResetToken).join(User, User.id == PasswordResetToken.user_id)
        .where(User.email == address)
    ).scalar_one()
    assert timedelta(minutes=29) < row.expires_at - datetime.now(UTC) <= timedelta(minutes=30)
    row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    db.close()
    assert _reset(token).status_code == 400
    assert _login(address, PASSWORD).status_code == 200


def test_a_refused_password_does_not_use_up_the_link(outbox) -> None:
    address = _email()
    _register(address)
    token = _token_for(address, outbox)
    assert _reset(token, "short").status_code == 422
    assert _reset(token).status_code == 200


def test_unknown_made_up_and_disabled(outbox) -> None:
    assert _reset("made-up-token").status_code == 400

    address = _email()
    _register(address)
    token = _token_for(address, outbox)
    db = SessionLocal()
    db.execute(select(User).where(User.email == address)).scalar_one().is_active = False
    db.commit()
    db.close()
    assert _reset(token).status_code == 400
    count = len(outbox)
    assert _forgot(address).status_code == 202
    assert len(outbox) == count


def test_only_a_hash_is_stored(outbox) -> None:
    address = _email()
    _register(address)
    token = _token_for(address, outbox)
    [row] = _rows(address)
    assert token not in row.token_hash
    assert len(row.token_hash) == 64


def test_known_and_unknown_addresses_get_the_same_answer_and_work(
    outbox, monkeypatch: pytest.MonkeyPatch
) -> None:
    address = _email()
    _register(address)
    jobs: list[tuple] = []
    monkeypatch.setattr(
        account_email_service,
        "email_queue",
        lambda: SimpleNamespace(enqueue=lambda *args, **kwargs: jobs.append((args, kwargs))),
    )
    known, unknown = _forgot(address), _forgot(_email())
    assert known.status_code == unknown.status_code == 202
    assert known.json()["data"] == unknown.json()["data"]
    assert len(jobs) == 2
    # Redis sees neither an address nor a token, only a user id or nothing.
    (known_args, options), (unknown_args, _) = jobs
    assert known_args[1] == unknown_args[1] == "password_reset"
    uuid.UUID(known_args[2])
    assert unknown_args[2] is None
    assert address not in repr(jobs)
    assert options["description"] == "account email: password_reset"
    assert _rows(address) == []


def test_limits_per_address_and_per_ip(outbox, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core import rate_limit

    address = _email()  # no account: the limit must not depend on one existing
    codes = [_forgot(address).status_code for _ in range(4)]
    assert codes == [202, 202, 202, 429]
    # Case and spaces don't dodge the limit.
    assert _forgot(address.upper()).status_code == 429

    rate_limit.limiter.reset()
    monkeypatch.setattr(rate_limit, "client_ip", lambda *_: f"10.9.{uuid.uuid4().hex[:6]}")
    assert _forgot(_email()).status_code == 202
    monkeypatch.setattr(rate_limit, "client_ip", lambda *_: "10.8.8.8")
    codes = [_forgot(_email()).status_code for _ in range(11)]
    assert codes == [202] * 10 + [429]
    codes = [_reset("nope").status_code for _ in range(11)]
    assert codes == [400] * 10 + [429]


def test_without_an_email_provider_it_says_so() -> None:
    resp = _forgot(_email())
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "EMAIL_UNAVAILABLE"


def test_deleting_the_account_removes_its_tokens(outbox) -> None:
    address = _email()
    _register(address)
    _token_for(address, outbox)
    access = _login(address, PASSWORD).json()["data"]["access_token"]
    resp = client.request(
        "DELETE",
        "/api/v1/users/me",
        json={"password": PASSWORD},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert resp.status_code == 200
    assert _rows(address) == []


# ── The sender ──


@pytest.fixture
def resend(monkeypatch: pytest.MonkeyPatch) -> dict:
    """Email on, with Resend's HTTP API faked."""
    state: dict = {"status": 200, "calls": []}
    settings = get_settings()
    monkeypatch.setattr(settings, "resend_api_key", " re_test ")
    monkeypatch.setattr(settings, "email_from", "Sentiora <no-reply@example.com>")

    def post(url: str, **kwargs):
        state["calls"].append((url, kwargs))
        if isinstance(state["status"], Exception):
            raise state["status"]
        return httpx.Response(state["status"], text="refused for victim@example.com")

    monkeypatch.setattr(email_service.httpx, "post", post)
    return state


MESSAGE = Email(subject="Hi", text="Body", html="<p>Body</p>")


def test_deliver_calls_resend_and_logs_no_personal_data(
    resend, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG, logger="app")
    assert email_service.deliver("victim@example.com", MESSAGE) is True
    [(url, kwargs)] = resend["calls"]
    assert url == "https://api.resend.com/emails"
    assert kwargs["headers"]["Authorization"] == "Bearer re_test"
    assert kwargs["json"]["to"] == ["victim@example.com"]
    assert kwargs["timeout"] == 10.0

    resend["status"] = 403
    assert email_service.deliver("victim@example.com", MESSAGE) is False
    assert "victim" not in caplog.text and "re_test" not in caplog.text


@pytest.mark.parametrize("problem", [429, 500, 503, httpx.ConnectTimeout("victim@example.com")])
def test_temporary_problems_are_retried_without_leaking(resend, problem) -> None:
    resend["status"] = problem
    with pytest.raises(EmailTemporaryError) as caught:
        email_service.deliver("victim@example.com", MESSAGE)
    assert "victim" not in str(caught.value)


def test_nothing_is_sent_when_email_is_off(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "resend_api_key", "re_test")
    # EMAIL_FROM unset, and the conftest guard fails any real call.
    assert email_service.deliver("victim@example.com", MESSAGE) is False


def test_link_is_escaped_in_the_html() -> None:
    html_body = email_service.password_reset_email('https://x/"><script>', 30).html
    assert "<script>" not in html_body


def test_job_ignores_missing_accounts(outbox) -> None:
    assert send_account_email("password_reset", None) is False
    assert send_account_email("password_reset", str(uuid.uuid4())) is False
    assert outbox == []


def test_production_needs_a_public_https_address_for_links() -> None:
    values = {
        "app_environment": "production",
        "jwt_secret_key": "x" * 40,
        "cors_origins": ["https://app.example.com"],
        "resend_api_key": "re_x",
        "email_from": "Sentiora <a@example.com>",
    }
    with pytest.raises(ValueError, match="APP_BASE_URL"):
        Settings(**values, app_base_url="http://localhost:5173")
    assert Settings(**values, app_base_url="https://app.example.com").email_enabled
