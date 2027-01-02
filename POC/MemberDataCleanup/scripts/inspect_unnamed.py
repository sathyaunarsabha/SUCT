"""Inspect canonical persons without names and their source records."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT person_id, member_code, origin_code, origin_source, full_name "
            "FROM person WHERE full_name = 'Unknown' OR TRIM(full_name) = ''"
        ).fetchall()
        for r in rows:
            srcs = conn.execute(
                "SELECT source_code, sheet_name, row_number, raw_json FROM source_records WHERE person_id = ?",
                (r["person_id"],),
            ).fetchall()
            print(dict(r))
            for s in srcs:
                raw = json.loads(s["raw_json"])
                print("   ", s["source_code"], s["sheet_name"], s["row_number"], str(raw)[:180])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
