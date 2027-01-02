"""Inspect identifier formatting distributions (no PII values beyond IDs)."""

from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    try:
        vals = [
            r[0] for r in conn.execute(
                "SELECT identifier_value FROM person_identifiers WHERE identifier_type = ?",
                ("trust_pattarai_id",),
            )
        ]
        pat = Counter(
            "P#-NNN" if re.match(r"^P\d-\d{3}$", v)
            else "P#-NN" if re.match(r"^P\d-\d{2}$", v)
            else "OTHER"
            for v in vals
        )
        print("trust_pattarai_id:", len(vals), dict(pat))
        print("sample P2:", [v for v in vals if v.startswith("P2-")][:12])
        print("sample P4:", [v for v in vals if v.startswith("P4-")][:12])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
