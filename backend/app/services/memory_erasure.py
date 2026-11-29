"""Erasing a deleted save (REBUILD_PLAN D23).

Deleting a save erases everything in it: text, title, address, summary, search
pieces and questions. A content-free row stays (id, owner, type, dates), because
the answer cache uses its ``deleted_at`` to drop answers made from the save.

A background job may be working on the save at that moment, so both sides take
the row's lock first: the deletion here, and every job before it writes
(``lock_live``). Whichever comes second sees what the other did.
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import null, select
from sqlalchemy.orm import Session as DBSession

from app.models.memory_item import MemoryItem
from app.repositories.chunk_repository import ChunkRepository
from app.services.enrichment_service import forget_enrichment


def lock_live(db: DBSession, item_id: UUID) -> bool:
    """Lock a save's row until commit; False when it was deleted meanwhile."""
    # no_autoflush: take this lock before any of the caller's pending writes.
    with db.no_autoflush:
        found = db.execute(
            select(MemoryItem.id)
            .where(MemoryItem.id == item_id, MemoryItem.deleted_at.is_(None))
            .with_for_update()
        ).scalar_one_or_none()
    return found is not None


def erase_item(db: DBSession, item: MemoryItem) -> None:
    """Erase a save whose row is locked, without committing."""
    forget_enrichment(db, item)
    ChunkRepository(db).delete_for_memory(item.id, item.user_id)
    item.url = ""
    item.title = ""
    item.content = None
    item.author = None
    item.favicon_url = None
    item.thumbnail_url = None
    item.domain = None
    item.language = None
    item.content_hash = None
    item.processing_error = None
    # null(): JSONB columns store None as JSON null otherwise.
    item.key_points = null()  # type: ignore[assignment]
    item.structured_content = null()  # type: ignore[assignment]
    item.extraction_quality_reasons = null()  # type: ignore[assignment]
    item.content_length = 0
    item.word_count = 0
    item.reading_time_seconds = 0
    item.raw_content_length = 0
    if item.deleted_at is None:
        item.deleted_at = datetime.now(UTC)
