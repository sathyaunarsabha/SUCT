"""Inspect staged source_records distributions (local diagnostic)."""

from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    try:
        unknown = conn.execute("SELECT COUNT(*) FROM person WHERE full_name = 'Unknown'").fetchone()[0]
        print("Unknown-named persons:", unknown)
        print("\nSource record counts (total / linked):")
        for r in conn.execute(
            "SELECT source_code, COUNT(*) AS n, "
            "SUM(CASE WHEN person_id IS NOT NULL THEN 1 ELSE 0 END) AS linked "
            "FROM source_records GROUP BY source_code ORDER BY source_code"
        ):
            print(f"  {r['source_code']:<16} {r['n']:<6} linked={r['linked']}")

        print("\nForm images with extractable IDs:", conn.execute(
            "SELECT COUNT(*) FROM source_records WHERE source_code='FORM_IMAGES' AND external_key IS NOT NULL"
        ).fetchone()[0])
        print("Form images without extractable IDs:", conn.execute(
            "SELECT COUNT(*) FROM source_records WHERE source_code='FORM_IMAGES' AND external_key IS NULL"
        ).fetchone()[0])

        print("\nColumns per source/sheet (top 25):")
        cols: dict[tuple[str, str], Counter] = defaultdict(Counter)
        for r in conn.execute("SELECT source_code, sheet_name, raw_json FROM source_records"):
            raw = json.loads(r["raw_json"])
            for k in raw:
                if not k.startswith("_"):
                    cols[(r["source_code"], r["sheet_name"])][k] += 1
        for (src, sheet), counter in sorted(cols.items()):
            print(f"  {src} / {sheet}: {dict(counter.most_common(25))}")

        print("\nVOLUNTEERS sample rows:")
        for r in conn.execute("SELECT sheet_name, raw_json, person_id FROM source_records WHERE source_code='VOLUNTEERS' LIMIT 6"):
            print(" ", r["sheet_name"], r["raw_json"][:260], "person=", r["person_id"])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
