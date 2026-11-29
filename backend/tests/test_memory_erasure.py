"""Deleting a save erases it, even against a running job (REBUILD_PLAN D23)."""

import json
import threading
import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.main import app
from app.models.memory_item import EnrichmentStatus, ItemStatus, MemoryItem
from app.services.enrichment_service import Enrichment, EnrichmentService
from app.workers.jobs import process_capture as capture
from scripts.erase_deleted_saves import count_leftovers, erase_leftovers

client = TestClient(app)
SECRET = "zebracorn"
BODY = " ".join(
    f"The {SECRET} handbook explains step {i} of keeping mountain bees calm." for i in range(40)
)


def _headers() -> dict[str, str]:
    email = f"erase_{uuid.uuid4().hex[:12]}@example.com"
    client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "ErasePassword123!",
            "full_name": "Erase Tester",
            "privacy_consent_version": get_settings().privacy_notice_version,
        },
    )
    login = client.post(
        "/api/v1/auth/login", json={"email": email, "password": "ErasePassword123!"}
    )
    return {"Authorization": f"Bearer {login.json()['data']['access_token']}"}


def _save(headers: dict[str, str]) -> str:
    resp = client.post(
        "/api/v1/memory-items",
        json={
            "source_type": "webpage",
            "url": f"https://example.org/{SECRET}/{uuid.uuid4().hex}",
            "title": f"{SECRET} title",
            "content": BODY,
            "author": f"{SECRET} author",
            "thumbnail_url": f"https://example.org/{SECRET}.png",
            "structured_content": [
                {"id": "n0", "type": "paragraph", "text": BODY, "order": 0, "parent_id": None}
            ],
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return str(resp.json()["data"]["id"])


def _delete(item_id: str, headers: dict[str, str]) -> int:
    return client.delete(f"/api/v1/memory-items/{item_id}", headers=headers).status_code


def _everything(item_id: str) -> str:
    """Every stored value that belongs to the save, as text."""
    db = SessionLocal()
    try:
        out = []
        for sql in (
            "SELECT row_to_json(m)::text FROM memory_items m WHERE id = :id",
            "SELECT row_to_json(c)::text FROM memory_chunks c WHERE memory_id = :id",
            "SELECT row_to_json(q)::text FROM memory_questions q WHERE memory_id = :id",
        ):
            out += [row[0] for row in db.execute(text(sql), {"id": item_id})]
        return "\n".join(out)
    finally:
        db.close()


def _row(item_id: str) -> dict:
    db = SessionLocal()
    try:
        [(value,)] = db.execute(
            text("SELECT row_to_json(m)::text FROM memory_items m WHERE id = :id"), {"id": item_id}
        ).all()
        return json.loads(value)
    finally:
        db.close()


def _enrichment() -> Enrichment:
    return Enrichment(
        summary=f"{SECRET} summary",
        key_points=[f"{SECRET} point"],
        questions=[(f"What is the {SECRET} handbook?", 0)],
        contexts={0: f"{SECRET} context"},
    )


def test_deleting_erases_every_stored_word() -> None:
    headers = _headers()
    item_id = _save(headers)
    db = SessionLocal()
    service = EnrichmentService(db)
    item = db.get(MemoryItem, uuid.UUID(item_id))
    service.store(item, service.chunks_for(item), _enrichment(), "groq:test")
    db.close()
    assert _everything(item_id).count(SECRET) > 5

    assert _delete(item_id, headers) == 200
    assert SECRET not in _everything(item_id)
    row = _row(item_id)
    assert row["deleted_at"] and row["content"] is None and row["structured_content"] is None
    assert row["key_points"] is None and row["extraction_quality_reasons"] is None
    assert (row["url"], row["title"], row["word_count"]) == ("", "", 0)

    assert client.get(f"/api/v1/memory-items/{item_id}", headers=headers).status_code == 404
    assert _delete(item_id, headers) == 404


def test_other_saves_and_other_users_are_untouched() -> None:
    mine, theirs = _headers(), _headers()
    first, second, other = _save(mine), _save(mine), _save(theirs)
    before = _everything(second), _everything(other)
    assert _delete(other, mine) == 404
    assert _delete(first, mine) == 200
    assert (_everything(second), _everything(other)) == before


def test_a_deleted_page_can_be_saved_again() -> None:
    headers = _headers()
    body = {
        "source_type": "webpage",
        "url": "https://example.org/again",
        "title": "Again",
        "content": BODY,
    }
    first = client.post("/api/v1/memory-items", json=body, headers=headers).json()["data"]["id"]
    assert _delete(first, headers) == 200
    again = client.post("/api/v1/memory-items", json=body, headers=headers)
    assert again.status_code == 201 and again.json()["data"]["id"] != first
    assert SECRET in _everything(again.json()["data"]["id"])


def _pending(headers: dict[str, str]) -> str:
    """A save put back to waiting, as if no job had run yet."""
    item_id = _save(headers)
    db = SessionLocal()
    item = db.get(MemoryItem, uuid.UUID(item_id))
    item.status = ItemStatus.pending
    db.commit()
    db.close()
    return item_id


def test_a_capture_job_does_not_write_a_deleted_save_back(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _headers()
    item_id = _pending(headers)
    original = capture.prepare_chunks

    def delete_meanwhile(item: MemoryItem):
        drafts = original(item)  # the job has the text in memory...
        assert _delete(item_id, headers) == 200  # ...when the user deletes the save
        return drafts

    monkeypatch.setattr(capture, "prepare_chunks", delete_meanwhile)
    # Nothing may be flushed before the job checks, or the deletion would wait on it.
    capture.process_capture(item_id)
    assert SECRET not in _everything(item_id)
    assert _row(item_id)["deleted_at"]


def test_a_deletion_waits_for_a_job_that_is_writing_then_erases_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _headers()
    item_id = _pending(headers)
    codes: list[int] = []
    threads: list[threading.Thread] = []

    def embed_while_deleting(chunks, label):
        thread = threading.Thread(target=lambda: codes.append(_delete(item_id, headers)))
        thread.start()
        thread.join(timeout=1.0)
        assert thread.is_alive()  # waiting for the job's lock
        threads.append(thread)
        return None

    monkeypatch.setattr(capture, "embed_chunks", embed_while_deleting)
    capture.process_capture(item_id)
    threads[0].join(timeout=10)
    assert codes == [200]
    assert SECRET not in _everything(item_id)


def test_an_enrichment_does_not_write_a_deleted_save_back(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    headers = _headers()
    item_id = _save(headers)
    db = SessionLocal()
    item = db.get(MemoryItem, uuid.UUID(item_id))
    item.enrichment_status = EnrichmentStatus.queued.value
    db.commit()
    service = EnrichmentService(db)

    def reply_after_delete(*_: object) -> tuple[Enrichment, str]:
        assert _delete(item_id, headers) == 200  # during the AI call
        return _enrichment(), "groq:test"

    monkeypatch.setattr(service, "generate", reply_after_delete)
    service.enrich_now(item)
    db.close()
    assert SECRET not in _everything(item_id)


def test_cached_answers_are_dropped_after_a_deletion() -> None:
    from app.services.answer_cache import library_version

    headers = _headers()
    keep, gone = _save(headers), _save(headers)
    db = SessionLocal()
    user_id = db.get(MemoryItem, uuid.UUID(keep)).user_id
    before = library_version(db, user_id)
    db.rollback()
    assert _delete(gone, headers) == 200
    assert library_version(db, user_id) != before
    db.close()


def test_the_script_counts_then_erases_old_deletions_only() -> None:
    headers = _headers()
    live, old = _save(headers), _save(headers)
    db = SessionLocal()
    db.get(MemoryItem, uuid.UUID(old)).deleted_at = datetime.now(UTC)  # the old way
    db.commit()
    db.close()
    before = count_leftovers()
    assert before >= 1
    assert SECRET in _everything(old)
    assert erase_leftovers() == before
    assert SECRET not in _everything(old)
    assert SECRET in _everything(live)
    assert count_leftovers() == 0
