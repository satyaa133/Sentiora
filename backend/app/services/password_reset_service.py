"""Forgotten passwords (REBUILD_PLAN W3)."""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session as DBSession

from app.core.security import hash_password
from app.repositories.auth_repository import AuthRepository
from app.repositories.password_reset_repository import PasswordResetRepository
from app.repositories.user_repository import UserRepository

RESET_MINUTES = 30

_INVALID = {
    "code": "AUTH_RESET_TOKEN_INVALID",
    "message": "This reset link has expired or was already used. Ask for a new one.",
}


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class PasswordResetService:
    def __init__(self, db: DBSession) -> None:
        self.db = db
        self.tokens = PasswordResetRepository(db)

    def account_for(self, email: str) -> UUID | None:
        """The active account that may reset its password, if any."""
        user = UserRepository(self.db).get_by_email(email)
        return user.id if user and user.is_active else None

    def create_token(self, user_id: UUID) -> str:
        """A new single-use token; only its hash is stored."""
        token = secrets.token_urlsafe(32)
        expires_at = datetime.now(UTC) + timedelta(minutes=RESET_MINUTES)
        self.tokens.replace(user_id, _hash(token), expires_at)
        return token

    def reset(self, token: str, new_password: str) -> UUID:
        """Set the password and end every session, in one transaction."""
        # Hashing is slow: do it before the token's row is locked.
        password_hash = hash_password(new_password)
        user_id = self.tokens.consume(_hash(token))
        user = UserRepository(self.db).get_by_id(user_id) if user_id else None
        if user is None or not user.is_active:
            self.db.rollback()
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail=_INVALID)
        user.password_hash = password_hash
        # The link arrived in that inbox, which proves the email (D26).
        user.is_email_verified = True
        # Commits the token, the password and the sessions together.
        AuthRepository(self.db).revoke_user_token_family(user.id)
        return user.id
