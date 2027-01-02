"""M3 consistency checks (counts only; no personal data printed)."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    try:
        checks = {
            "duplicate_member_codes": conn.execute(
                "SELECT COUNT(*) FROM (SELECT member_code FROM person GROUP BY member_code HAVING COUNT(*) > 1)"
            ).fetchone()[0],
            "persons_without_member_code": conn.execute(
                "SELECT COUNT(*) FROM person WHERE member_code IS NULL OR member_code NOT LIKE 'SUCT-%'"
            ).fetchone()[0],
            "persons_without_identifiers": conn.execute(
                "SELECT COUNT(*) FROM person p WHERE NOT EXISTS (SELECT 1 FROM person_identifiers i WHERE i.person_id = p.person_id)"
            ).fetchone()[0],
            "orphan_source_links": conn.execute(
                "SELECT COUNT(*) FROM source_records s WHERE s.person_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM person p WHERE p.person_id = s.person_id)"
            ).fetchone()[0],
            "duplicate_identifier_keys": conn.execute(
                "SELECT COUNT(*) FROM (SELECT identifier_type, identifier_value FROM person_identifiers GROUP BY 1,2 HAVING COUNT(*) > 1)"
            ).fetchone()[0],
        }
        print("Consistency checks:", checks)

        origins = Counter(row[0] for row in conn.execute("SELECT origin_code FROM person"))
        print("Origins:", dict(origins))
        print("Code sequence values:", [tuple(r) for r in conn.execute("SELECT * FROM code_sequences ORDER BY origin_code")])

        reasons = Counter()
        for (payload,) in conn.execute(
            "SELECT payload_json FROM review_items WHERE item_type = 'ambiguous_id'"
        ):
            data = json.loads(payload)
            reasons[data.get("reason", "conflicting rows for same ID")] += 1
        print("Ambiguous ID reasons:", dict(reasons))
        print("Identifier types:", [tuple(r) for r in conn.execute(
            "SELECT identifier_type, COUNT(*) FROM person_identifiers GROUP BY identifier_type ORDER BY COUNT(*) DESC"
        )])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
