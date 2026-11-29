"""Email verification codes (REBUILD_PLAN W8, D26)."""

import logging
import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import fakeredis
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core import rate_limit
from app.core.config import Settings, get_settings
from app.core.db import SessionLocal
from app.core.disposable_domains import DISPOSABLE_DOMAINS, is_disposable
from app.core.redis_client import shared_redis
from app.main import app
from app.services import account_email_service, email_service
from app.services.email_templates import Email

client = TestClient(app)
PASSWORD = "VerifyPassword123!"


@pytest.fixture
def redis() -> fakeredis.FakeRedis:
    fake = fakeredis.FakeRedis()
    shared_redis.use(fake)
    return fake


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch, redis: fakeredis.FakeRedis) -> list[tuple[str, Email]]:
    """Verification on, with a fake sender."""
    sent: list[tuple[str, Email]] = []
    settings = get_settings()
    monkeypatch.setattr(settings, "require_email_verification", True)
    monkeypatch.setattr(settings, "resend_api_key", "re_test")
    monkeypatch.setattr(settings, "email_from", "Sentiora <no-reply@example.com>")
    monkeypatch.setattr(
        email_service, "deliver", lambda to, email: bool(sent.append((to, email)) or True)
    )
    return sent


@pytest.fixture
def no_limits(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.api.v1.auth_routes.limit_resend_code", lambda *_: None)
    monkeypatch.setattr("app.api.v1.auth_routes.limit_verify_code", lambda *_: None)


def _email() -> str:
    return f"w8_{uuid.uuid4().hex[:12]}@example.com"


def _register(email: str):
    return client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "full_name": "Ada Lovelace",
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )


def _login(email: str, password: str = PASSWORD):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def _verify(email: str, code: str):
    return client.post("/api/v1/auth/verify-email", json={"email": email, "code": code})


def _resend(email: str):
    return client.post("/api/v1/auth/resend-verification", json={"email": email})


def _code(outbox: list[tuple[str, Email]], address: str) -> str:
    mail = [m for to, m in outbox if to == address and "Confirm" in m.subject][-1]
    match = re.search(r"^(\d{6})$", mail.text, re.M)
    assert match
    return match.group(1)


def _wrong(code: str) -> str:
    return f"{(int(code) + 1) % 1_000_000:06d}"


def _user(email: str):
    db = SessionLocal()
    try:
        return db.execute(
            text(
                "SELECT id, is_email_verified, email_verification_required FROM users WHERE email=:e"
            ),
            {"e": email},
        ).one()
    finally:
        db.close()


def test_off_by_default_sign_up_works_as_before() -> None:
    address = _email()
    data = _register(address).json()["data"]
    assert data["verification_required"] is False
    assert _login(address).status_code == 200
    user = _user(address)
    assert user.email_verification_required is False
    assert user.is_email_verified is False  # nobody proved it, so nothing says so


def test_no_sign_in_until_the_code_is_entered(outbox) -> None:
    address = _email()
    resp = _register(address)
    assert resp.status_code == 201
    assert resp.json()["data"]["verification_required"] is True
    blocked = _login(address)
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "AUTH_EMAIL_NOT_VERIFIED"
    assert "access_token" not in blocked.text

    code = _code(outbox, address)
    assert _verify(address, _wrong(code)).status_code == 400
    assert _verify(address.upper(), code).status_code == 200
    assert _login(address).status_code == 200
    assert _user(address).is_email_verified is True
    # Used once.
    assert _verify(address, code).status_code == 400


def test_a_wrong_password_never_says_unverified(outbox) -> None:
    address = _email()
    _register(address)
    wrong = _login(address, "NotThePassword1")
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "AUTH_INVALID_CREDENTIALS"


def test_accounts_from_before_keep_signing_in_and_are_not_called_verified(
    redis, monkeypatch: pytest.MonkeyPatch
) -> None:
    address = _email()
    _register(address)
    monkeypatch.setattr(get_settings(), "require_email_verification", True)
    assert _login(address).status_code == 200
    assert _user(address).is_email_verified is False


def test_switching_it_off_lets_waiting_accounts_in(
    outbox, monkeypatch: pytest.MonkeyPatch
) -> None:
    address = _email()
    _register(address)
    assert _login(address).status_code == 403
    monkeypatch.setattr(get_settings(), "require_email_verification", False)
    assert _login(address).status_code == 200


def test_five_tries_then_even_the_right_code_fails(outbox, no_limits) -> None:
    address = _email()
    _register(address)
    code = _code(outbox, address)
    for _ in range(5):
        assert _verify(address, _wrong(code)).status_code == 400
    assert _verify(address, code).status_code == 400
    # A new code starts again.
    assert _resend(address).status_code == 202
    assert _verify(address, _code(outbox, address)).status_code == 200


def test_parallel_guesses_share_the_five_tries(outbox, no_limits) -> None:
    address = _email()
    _register(address)
    code = _code(outbox, address)
    guesses = [_wrong(code)] * 20
    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(lambda guess: _verify(address, guess).status_code, guesses))
    assert set(codes) == {400}
    assert _verify(address, code).status_code == 400


def test_a_new_code_cancels_the_old_one_and_codes_expire(outbox, redis, no_limits) -> None:
    address = _email()
    _register(address)
    first = _code(outbox, address)
    _resend(address)
    second = _code(outbox, address)
    if first != second:
        assert _verify(address, first).status_code == 400
    key = f"sentiora:otp:{_user(address).id}"
    assert 590 <= redis.ttl(key) <= 600
    redis.delete(key)  # as if ten minutes passed
    assert _verify(address, second).status_code == 400


def test_the_code_is_stored_only_as_a_keyed_hash(outbox, redis) -> None:
    address = _email()
    _register(address)
    code = _code(outbox, address)
    stored = redis.get(f"sentiora:otp:{_user(address).id}")
    assert stored is not None and code.encode() not in stored and len(stored) == 64
    import hashlib

    assert stored.decode() != hashlib.sha256(code.encode()).hexdigest()


def test_no_code_or_address_in_responses_logs_or_jobs(
    outbox, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    caplog.set_level(logging.DEBUG, logger="app")
    address = _email()
    resp = _register(address)
    code = _code(outbox, address)
    assert code not in resp.text and code not in caplog.text
    assert address not in caplog.text
    mail = outbox[-1][1]
    assert code not in mail.subject
    assert f"{code[:3]} {code[3:]}" in mail.html

    jobs: list[tuple] = []
    monkeypatch.setattr(
        account_email_service,
        "email_queue",
        lambda: SimpleNamespace(enqueue=lambda *a, **k: jobs.append((a, k))),
    )
    other = _email()
    _register(other)
    assert other not in repr(jobs) and jobs[0][0][1] == "verify_email"


def test_resending_gives_nothing_away(outbox, monkeypatch: pytest.MonkeyPatch) -> None:
    jobs: list[tuple] = []
    monkeypatch.setattr(
        account_email_service,
        "email_queue",
        lambda: SimpleNamespace(enqueue=lambda *a, **k: jobs.append((a, k))),
    )
    waiting, done = _email(), _email()
    _register(waiting)
    _register(done)
    db = SessionLocal()
    db.execute(text("UPDATE users SET is_email_verified=true WHERE email=:e"), {"e": done})
    db.commit()
    db.close()
    jobs.clear()
    answers = [_resend(address) for address in (waiting, done, _email())]
    assert {a.status_code for a in answers} == {202}
    assert len({str(a.json()["data"]) for a in answers}) == 1
    assert [bool(args[2]) for args, _ in jobs] == [True, False, False]


def test_failures_look_the_same(outbox, no_limits) -> None:
    waiting = _email()
    _register(waiting)
    code = _code(outbox, waiting)
    bodies = {
        str(_verify(address, guess).json()["error"])
        for address, guess in ((waiting, _wrong(code)), (_email(), "123456"))
    }
    assert len(bodies) == 1
    for bad in ("12345", "1234567", "abcdef", "12 456", "１２３４５６", ""):
        assert _verify(waiting, bad).status_code == 422, bad


def test_limits(outbox, monkeypatch: pytest.MonkeyPatch) -> None:
    address = _email()
    assert [_resend(address).status_code for _ in range(2)] == [202, 429]
    assert _resend(address.upper()).status_code == 429

    monkeypatch.setattr(rate_limit, "client_ip", lambda *_: "10.7.7.7")
    codes = [_resend(_email()).status_code for _ in range(11)]
    assert codes == [202] * 10 + [429]
    monkeypatch.setattr(rate_limit, "client_ip", lambda *_: f"10.6.{uuid.uuid4().hex[:6]}")
    target = _email()
    assert [_verify(target, "000000").status_code for _ in range(21)] == [400] * 20 + [429]


def test_without_redis_nothing_is_verified(outbox) -> None:
    address = _email()
    _register(address)
    code = _code(outbox, address)
    shared_redis.use(None)
    resp = _verify(address, code)
    assert resp.status_code == 503
    assert _login(address).status_code == 403


def test_a_password_reset_proves_the_email(outbox) -> None:
    address = _email()
    _register(address)
    client.post("/api/v1/auth/forgot-password", json={"email": address})
    link = [email for to, email in outbox if to == address][-1].text
    token = re.search(r"#token=([\w-]+)", link).group(1)
    new = "BrandNewPassword456!"
    resp = client.post(
        "/api/v1/auth/reset-password", json={"reset_token": token, "new_password": new}
    )
    assert resp.status_code == 200
    assert _login(address, new).status_code == 200
    assert _login(address).status_code == 401  # whoever registered it is out


def test_deleting_the_account_clears_its_code(outbox, redis, no_limits) -> None:
    address = _email()
    _register(address)
    _verify(address, _code(outbox, address))
    user_id = _user(address).id
    redis.set(f"sentiora:otp:{user_id}", "x")
    redis.set(f"sentiora:otp-tries:{user_id}", "1")
    token = _login(address).json()["data"]["access_token"]
    resp = client.request(
        "DELETE",
        "/api/v1/users/me",
        json={"password": PASSWORD},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert redis.keys(f"*{user_id}*") == []


def test_production_refuses_verification_without_email() -> None:
    values = {
        "app_environment": "production",
        "jwt_secret_key": "x" * 40,
        "cors_origins": ["https://app.example.com"],
        "app_base_url": "https://app.example.com",
        "require_email_verification": True,
        "resend_api_key": "",
        "email_from": "",
    }
    with pytest.raises(ValueError, match="REQUIRE_EMAIL_VERIFICATION"):
        Settings(**values)
    Settings(**{**values, "resend_api_key": "re_x", "email_from": "a@example.com"})


# ── Which addresses may sign up ──


@pytest.mark.parametrize(
    "address", ["ceo@acme-robotics.in", "me@my-own-domain.dev", "x@iitb.ac.in", "a@gmail.com"]
)
def test_company_and_own_domains_can_sign_up(address: str) -> None:
    unique = f"{uuid.uuid4().hex[:8]}.{address}"
    assert _register(unique).status_code == 201


@pytest.mark.parametrize("domain", ["mailinator.com", "YOPMAIL.com", "x.guerrillamail.com"])
def test_throwaway_addresses_cannot(domain: str) -> None:
    assert _register(f"a@{domain}").status_code == 422
    assert not is_disposable("notmailinator.com")


def test_the_web_list_is_the_same() -> None:
    source = Path(__file__).resolve().parents[2] / "shared/src/ui/emailAddress.ts"
    listed = set(re.findall(r'^\s+"([a-z0-9.-]+)",$', source.read_text(encoding="utf8"), re.M))
    assert listed == set(DISPOSABLE_DOMAINS)
