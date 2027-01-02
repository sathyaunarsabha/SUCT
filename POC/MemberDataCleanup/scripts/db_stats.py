"""Print counts of staged records, highlights, and review items."""

from __future__ import annotations

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection
from backend.app.main import stats


def main() -> None:
    print("Tables:", stats())
    conn = get_connection()
    try:
        print("Highlights:", [tuple(r) for r in conn.execute(
            "SELECT highlight_reason, COUNT(*) FROM source_records WHERE highlight_reason IS NOT NULL GROUP BY highlight_reason"
        )])
        print("Review items:", [tuple(r) for r in conn.execute(
            "SELECT item_type, COUNT(*) FROM review_items GROUP BY item_type"
        )])
        print("Batches:", [tuple(r) for r in conn.execute(
            "SELECT source_code, COUNT(*), SUM(row_count) FROM import_batches GROUP BY source_code"
        )])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
