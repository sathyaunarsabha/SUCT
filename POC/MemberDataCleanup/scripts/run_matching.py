"""Run M3 clustering, member ID allocation, and candidate generation."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection, init_db
from backend.app.pipeline import run_matching


def main() -> None:
    init_db()
    summary = run_matching(reset=True)
    print("M3 matching complete:")
    for key, value in vars(summary).items():
        print(f"  {key}: {value}")

    conn = get_connection()
    try:
        print("\nOrigin distribution:", [tuple(r) for r in conn.execute(
            "SELECT origin_code, COUNT(*) FROM person GROUP BY origin_code ORDER BY COUNT(*) DESC"
        )])
        print("Review items:", [tuple(r) for r in conn.execute(
            "SELECT item_type, COUNT(*) FROM review_items GROUP BY item_type ORDER BY COUNT(*) DESC"
        )])
        print("Candidate score buckets:", [tuple(r) for r in conn.execute(
            "SELECT CASE WHEN score >= 70 THEN '>=70' WHEN score >= 55 THEN '55-69' ELSE '40-54' END AS bucket, COUNT(*) "
            "FROM match_candidates GROUP BY bucket ORDER BY bucket DESC"
        )])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
