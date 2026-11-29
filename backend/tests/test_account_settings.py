"""Profile settings and password change (REBUILD_PLAN W2)."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app

client = TestClient(app)
PASSWORD = "FirstPassword123!"
NEW_PASSWORD = "SecondPassword456!"


def _register(email: str, password: str = PASSWORD) -> int:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": "Ada Lovelace",
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )
    return resp.status_code


def _login(email: str, password: str = PASSWORD):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def _headers(email: str) -> dict[str, str]:
    assert _register(email) == 201
    return {"Authorization": f"Bearer {_login(email).json()['data']['access_token']}"}


def _profile(headers: dict[str, str]) -> dict:
    return client.get("/api/v1/users/me", headers=headers).json()["data"]["profile"]


def test_profile_is_saved_and_one_field_leaves_the_other() -> None:
    headers = _headers("w2_profile@example.com")
    resp = client.patch(
        "/api/v1/users/me/profile",
        json={"display_name": "  Countess   Ada ", "timezone": "Asia/Kolkata"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["display_name"] == "Countess Ada"

    client.patch("/api/v1/users/me/profile", json={"display_name": "Ada"}, headers=headers)
    saved = _profile(headers)
    assert (saved["display_name"], saved["timezone"]) == ("Ada", "Asia/Kolkata")


@pytest.mark.parametrize(
    "body",
    [
        {"display_name": "   "},
        {"display_name": "x" * 81},
        {"display_name": "Ada\u202eevil"},
        {"timezone": "Mars/Olympus"},
        {"timezone": "America"},
        {"timezone": "../../etc/passwd"},
        {"timezone": ""},
    ],
)
def test_profile_refuses_bad_values(body: dict[str, str]) -> None:
    headers = _headers(f"w2_bad_{uuid.uuid4().hex[:12]}@example.com")
    before = _profile(headers)
    assert client.patch("/api/v1/users/me/profile", json=body, headers=headers).status_code == 422
    assert _profile(headers) == before


def test_profile_needs_sign_in_and_only_changes_the_caller() -> None:
    assert client.patch("/api/v1/users/me/profile", json={"display_name": "X"}).status_code == 401
    one = _headers("w2_one@example.com")
    two = _headers("w2_two@example.com")
    client.patch("/api/v1/users/me/profile", json={"display_name": "Only One"}, headers=one)
    assert _profile(two)["display_name"] == "Ada Lovelace"


def test_change_password_replaces_it_and_ends_every_session() -> None:
    email = "w2_change@example.com"
    headers = _headers(email)
    other_device = _login(email).json()["data"]["refresh_token"]

    resp = client.put(
        "/api/v1/auth/change-password",
        json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
        headers=headers,
    )
    assert resp.status_code == 200
    assert _login(email).status_code == 401
    assert _login(email, NEW_PASSWORD).status_code == 200
    refresh = client.post("/api/v1/auth/refresh-token", json={"refresh_token": other_device})
    assert refresh.status_code == 401


def test_wrong_current_password_changes_nothing() -> None:
    email = "w2_wrong@example.com"
    headers = _headers(email)
    resp = client.put(
        "/api/v1/auth/change-password",
        json={"current_password": "NotMyPassword1", "new_password": NEW_PASSWORD},
        headers=headers,
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "AUTH_INVALID_CREDENTIALS"
    assert _login(email).status_code == 200


def test_password_guesses_are_limited_per_account(monkeypatch: pytest.MonkeyPatch) -> None:
    headers = _headers("w2_limit@example.com")
    monkeypatch.setattr(get_settings(), "rate_limit_login_per_minute", 3)
    # A new address each time, so only the per-account limit can stop it.
    from app.core import rate_limit

    calls = iter(range(100))
    monkeypatch.setattr(rate_limit, "client_ip", lambda *_: f"10.0.0.{next(calls)}")
    codes = [
        client.put(
            "/api/v1/auth/change-password",
            json={"current_password": "NotMyPassword1", "new_password": NEW_PASSWORD},
            headers=headers,
        ).status_code
        for _ in range(4)
    ]
    assert codes == [401, 401, 401, 429]


def test_passwords_over_72_bytes_are_refused() -> None:
    assert _register("w2_long_ok@example.com", "A1" + "x" * 70) == 201
    assert _register("w2_long_bad@example.com", "A1" + "x" * 71) == 422
    # 36 characters, but 74 bytes
    assert _register("w2_long_utf8@example.com", "A1" + "é" * 36) == 422

    headers = _headers("w2_long_change@example.com")
    resp = client.put(
        "/api/v1/auth/change-password",
        json={"current_password": PASSWORD, "new_password": "A1" + "x" * 71},
        headers=headers,
    )
    assert resp.status_code == 422
