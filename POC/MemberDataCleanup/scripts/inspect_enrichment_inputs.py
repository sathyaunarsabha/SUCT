"""Inspect date/donation/attendance/relationship columns before writing enrichment."""

from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT source_code, sheet_name, raw_json FROM source_records").fetchall()
        value_counts: dict[tuple[str, str], Counter] = defaultdict(Counter)
        donation_samples: list[str] = []
        planning_samples: list[dict] = []
        relationship_samples: list[dict] = []
        for r in rows:
            raw = json.loads(r["raw_json"])
            src, sheet = r["source_code"], r["sheet_name"]
            if src == "ZOOM_SS":
                if sheet.startswith("Planning_"):
                    planning_samples.append(raw)
                for k, v in raw.items():
                    if re.search(r"202[456]|OCT|NOV|SEP|March|Classes Attended", str(k), re.I):
                        value_counts[(sheet, k)][str(v)[:30]] += 1
                    if "Amount Donated" in str(k) and v:
                        if len(donation_samples) < 40:
                            donation_samples.append(f"{sheet} | {k} | {v}")
            if src == "MASTER" and sheet in {"Member", "Non Pattarai", "New Members wo ID"}:
                for k in ("Spouse name", "Spouse ID", "Spouse id", "mbr_children1_name", "mbr_children2_name", "3rd Children", "3rd child name", "mbr_refered_by"):
                    if raw.get(k):
                        if len(relationship_samples) < 25:
                            relationship_samples.append({k: raw[k], "mbr_id": raw.get("mbr_id"), "mbr_fname": raw.get("mbr_fname")})
        print("=== Distinct marker values for session date columns (top 10 each) ===")
        for (sheet, col), c in sorted(value_counts.items()):
            print(f"  {sheet} / {col}: {dict(c.most_common(10))}")
        print("\n=== Donation samples ===")
        for s in donation_samples:
            print(" ", s)
        print("\n=== Planning samples ===")
        for s in planning_samples[:8]:
            print(" ", {k: v for k, v in s.items() if k != "_row_number"})
        print("\n=== Relationship samples ===")
        for s in relationship_samples:
            print(" ", s)
        print("\n=== Doubts review items ===")
        for r in conn.execute("SELECT payload_json FROM review_items WHERE item_type='master_doubts'"):
            print(" ", r["payload_json"])
        print("\n=== Exceptions / volunteer requirement review items ===")
        for r in conn.execute("SELECT item_type, payload_json FROM review_items WHERE item_type IN ('exception','volunteer_requirement') LIMIT 10"):
            print(" ", r["item_type"], r["payload_json"])
    finally:
        conn.close()


if __name__ == "__main__":
    main()
