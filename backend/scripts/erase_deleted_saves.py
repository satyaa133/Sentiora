"""Erase the content of saves deleted before deletion erased it (REBUILD_PLAN D23).

    python -m scripts.erase_deleted_saves            # count only, changes nothing
    python -m scripts.erase_deleted_saves --apply    # erase; can't be undone

Run from backend/. Live saves are never touched.
"""

from __future__ import annotations

import argparse

from sqlalchemy import func, or_, select

from app.core.db import SessionLocal
from app.models.memory_item import MemoryItem
from app.services.memory_erasure import erase_item

_LEFTOVERS = (
    MemoryItem.deleted_at.is_not(None),
    or_(
        MemoryItem.content.is_not(None),
        MemoryItem.title != "",
        MemoryItem.url != "",
        MemoryItem.summary.is_not(None),
    ),
)


def count_leftovers() -> int:
    db = SessionLocal()
    try:
        return int(
            db.execute(select(func.count(MemoryItem.id)).where(*_LEFTOVERS)).scalar_one()
        )
    finally:
        db.close()


def erase_leftovers() -> int:
    db = SessionLocal()
    erased = 0
    try:
        items = db.execute(select(MemoryItem).where(*_LEFTOVERS).with_for_update()).scalars()
        for item in items.all():
            erase_item(db, item)
            erased += 1
        db.commit()
    finally:
        db.close()
    return erased


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="erase (can't be undone)")
    if parser.parse_args().apply:
        print(f"Erased {erase_leftovers()} deleted save(s).")
    else:
        print(f"{count_leftovers()} deleted save(s) still hold content. Nothing was changed.")


if __name__ == "__main__":
    main()
