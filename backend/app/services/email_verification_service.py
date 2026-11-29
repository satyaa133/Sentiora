"""Email verification codes (REBUILD_PLAN W8, D26).

A code is six digits, lives ten minutes in Redis as an HMAC keyed with the
server secret, and allows five tries. It is made inside the email job, so it is
never in a queued job, a log or a response.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from typing import cast
from uuid import UUID

from fastapi import HTTPException, status
from redis import Redis
from sqlalchemy.orm import Session as DBSession

from app.core.config import get_settings
from app.core.redis_client import KEY_PREFIX, RedisUnavailableError, shared_redis
from app.models.user import User
from app.repositories.user_repository import UserRepository

CODE_SECONDS = 600
MAX_TRIES = 5

_INVALID = {
    "code": "AUTH_CODE_INVALID",
    "message": "That code is wrong or has expired. Check it, or ask for a new one.",
}
EMAIL_UNAVAILABLE = {
    "code": "EMAIL_UNAVAILABLE",
    "message": "Email verification isn't available right now. Please try again soon.",
}


# Both keys carry the user id, so deleting the account removes them.
def _code_key(user_id: UUID) -> str:
    return f"{KEY_PREFIX}otp:{user_id}"


def _tries_key(user_id: UUID) -> str:
    return f"{KEY_PREFIX}otp-tries:{user_id}"


def _digest(user_id: UUID, code: str) -> str:
    key = get_settings().jwt_secret_key.encode("utf-8")
    return hmac.new(key, f"otp:{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def must_verify(user: User) -> bool:
    """No tokens for this account yet."""
    return (
        get_settings().require_email_verification
        and user.email_verification_required
        and not user.is_email_verified
    )


def create_code(user_id: UUID) -> str:
    """A new code; the earlier one stops working and the tries start again."""
    code = f"{secrets.randbelow(1_000_000):06d}"
    digest = _digest(user_id, code)

    def store(client: Redis) -> None:
        pipe = client.pipeline(transaction=True)
        pipe.set(_code_key(user_id), digest, ex=CODE_SECONDS)
        pipe.delete(_tries_key(user_id))
        pipe.execute()

    shared_redis.run(store)
    return code


def _consume(user_id: UUID, code: str) -> bool:
    """True for exactly one request with the right code."""

    def check(client: Redis) -> bool:
        # Count the try first, so parallel guesses can't share one.
        pipe = client.pipeline(transaction=True)
        pipe.incr(_tries_key(user_id))
        pipe.expire(_tries_key(user_id), CODE_SECONDS)
        pipe.get(_code_key(user_id))
        tries, _, stored = pipe.execute()
        if stored is None or int(tries) > MAX_TRIES:
            client.delete(_code_key(user_id))
            return False
        expected = cast(bytes, stored).decode()
        if not hmac.compare_digest(expected, _digest(user_id, code)):
            return False
        # Only one request gets to delete it.
        return bool(client.delete(_code_key(user_id)))

    return shared_redis.run(check)


class EmailVerificationService:
    def __init__(self, db: DBSession) -> None:
        self.db = db
        self.users = UserRepository(db)

    def account_to_verify(self, email: str) -> UUID | None:
        user = self.users.get_by_email(email)
        return user.id if user and user.is_active and must_verify(user) else None

    def verify(self, email: str, code: str) -> UUID:
        """Mark the email verified; returns the account. Every failure looks the same."""
        user_id = self.account_to_verify(email)
        # An unknown address does the same work against an id nobody has.
        target = user_id or UUID(int=0)
        try:
            right = _consume(target, code)
        except RedisUnavailableError:
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, detail=EMAIL_UNAVAILABLE
            ) from None
        user = self.users.get_by_id(user_id) if user_id and right else None
        if user is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=_INVALID)
        user.is_email_verified = True
        self.db.commit()
        return user.id
