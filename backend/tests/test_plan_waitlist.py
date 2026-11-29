"""Waitlist for paid plans (REBUILD_PLAN W5)."""

import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.main import app
from app.models.plan_waitlist import PlanWaitlist
from app.models.user import User

client = TestClient(app)
PASSWORD = "WaitPassword123!"


def _account() -> tuple[str, dict[str, str]]:
    email = f"wait_{uuid.uuid4().hex[:12]}@example.com"
    client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "full_name": "Wait Tester",
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )
    login = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    return email, {"Authorization": f"Bearer {login.json()['data']['access_token']}"}


def _join(headers: dict[str, str], plan: str = "plus", interval: str = "monthly"):
    return client.post(
        "/api/v1/plans/waitlist", json={"plan": plan, "interval": interval}, headers=headers
    )


def _rows(email: str) -> list[tuple[str, str]]:
    db = SessionLocal()
    try:
        return [
            (row.plan, row.interval)
            for row in db.execute(
                select(PlanWaitlist).join(User, User.id == PlanWaitlist.user_id)
                .where(User.email == email)
            ).scalars()
        ]
    finally:
        db.close()


def test_joining_and_changing_the_choice_keeps_one_row() -> None:
    email, headers = _account()
    resp = _join(headers, "student", "yearly")
    assert resp.status_code == 200
    assert resp.json()["data"] == {"plan": "student", "interval": "yearly"}
    assert _join(headers, "pro", "monthly").status_code == 200
    assert _rows(email) == [("pro", "monthly")]


def test_two_clicks_at_once_make_one_row() -> None:
    email, headers = _account()
    with ThreadPoolExecutor(max_workers=4) as pool:
        codes = list(pool.map(lambda _: _join(headers).status_code, range(4)))
    assert codes == [200] * 4
    assert _rows(email) == [("plus", "monthly")]


@pytest.mark.parametrize(
    "plan,interval", [("free", "monthly"), ("business", "yearly"), ("plus", "weekly"), ("", "")]
)
def test_unknown_plans_are_refused(plan: str, interval: str) -> None:
    email, headers = _account()
    assert _join(headers, plan, interval).status_code == 422
    assert _rows(email) == []


def test_needs_sign_in_and_is_limited() -> None:
    assert _join({}).status_code == 401
    _, headers = _account()
    codes = [_join(headers).status_code for _ in range(11)]
    assert codes == [200] * 10 + [429]


def test_deleting_the_account_removes_it() -> None:
    email, headers = _account()
    _join(headers)
    resp = client.request(
        "DELETE", "/api/v1/users/me", json={"password": PASSWORD}, headers=headers
    )
    assert resp.status_code == 200
    db = SessionLocal()
    try:
        orphans = db.execute(
            select(PlanWaitlist.id).outerjoin(User, User.id == PlanWaitlist.user_id)
            .where(User.id.is_(None))
        ).all()
    finally:
        db.close()
    assert orphans == [] and _rows(email) == []
