from datetime import UTC, datetime
from typing import cast
from uuid import UUID

from sqlalchemy import delete, update
from sqlalchemy.orm import Session as DBSession

from app.models.password_reset import PasswordResetToken


class PasswordResetRepository:
    def __init__(self, db: DBSession) -> None:
        self.db = db

    def replace(self, user_id: UUID, token_hash: str, expires_at: datetime) -> None:
        """Store a new token; the user's earlier ones stop working."""
        self.db.execute(
            delete(PasswordResetToken).where(PasswordResetToken.user_id == user_id)
        )
        self.db.add(
            PasswordResetToken(
                user_id=user_id, token_hash=token_hash, expires_at=expires_at
            )
        )
        self.db.commit()

    def consume(self, token_hash: str) -> UUID | None:
        """Mark a live token used and return its user, without committing.

        One UPDATE, so two requests with the same link can't both succeed.
        """
        now = datetime.now(UTC)
        result = self.db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.token_hash == token_hash,
                PasswordResetToken.used_at.is_(None),
                PasswordResetToken.expires_at > now,
            )
            .values(used_at=now)
            .returning(PasswordResetToken.user_id)
        ).scalar_one_or_none()
        return cast(UUID | None, result)
