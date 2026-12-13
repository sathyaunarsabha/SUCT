from __future__ import annotations

import sys
from pathlib import Path

from sqlalchemy import select

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app.database import SessionLocal, init_db  # noqa: E402
from app.models import User  # noqa: E402
from app.services.users import import_users_csv  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python -m app.scripts.import_users <path-to-csv>")
        return 2

    csv_path = Path(sys.argv[1]).expanduser().resolve()
    if not csv_path.exists():
        print(f"File not found: {csv_path}")
        return 2

    init_db()
    with SessionLocal() as db:
        summary = import_users_csv(db, csv_path.read_bytes())
        count = len(db.scalars(select(User)).all())
        print(
            f"Imported users: {summary.created} created, {summary.updated} updated, "
            f"{summary.skipped} skipped. Total users: {count}"
        )
        for error in summary.errors:
            print(f"  - {error}")

    return 0 if not summary.errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
