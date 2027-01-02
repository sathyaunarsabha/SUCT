"""M5/M6 integrity validation for canonical roles, donations, documents and rules."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection


def main() -> None:
    conn = get_connection()
    checks: list[tuple[str, int]] = []
    checks.append(("orphan person_roles", conn.execute(
        "SELECT COUNT(*) FROM person_roles r LEFT JOIN person p ON p.person_id = r.person_id WHERE p.person_id IS NULL"
    ).fetchone()[0]))
    checks.append(("orphan donations", conn.execute(
        "SELECT COUNT(*) FROM donations d LEFT JOIN person p ON p.person_id = d.person_id WHERE p.person_id IS NULL"
    ).fetchone()[0]))
    checks.append(("orphan session_attendance", conn.execute(
        "SELECT COUNT(*) FROM session_attendance a LEFT JOIN person p ON p.person_id = a.person_id WHERE p.person_id IS NULL"
    ).fetchone()[0]))
    checks.append(("orphan person_documents", conn.execute(
        "SELECT COUNT(*) FROM person_documents d LEFT JOIN person p ON p.person_id = d.person_id "
        "WHERE d.person_id IS NOT NULL AND p.person_id IS NULL"
    ).fetchone()[0]))
    checks.append(("unnamed canonical persons", conn.execute(
        "SELECT COUNT(*) FROM person WHERE full_name = 'Unknown' OR TRIM(full_name) = ''"
    ).fetchone()[0]))
    checks.append(("duplicate identifier keys", conn.execute(
        "SELECT COUNT(*) FROM (SELECT identifier_type, identifier_value FROM person_identifiers "
        "GROUP BY identifier_type, identifier_value HAVING COUNT(*) > 1)"
    ).fetchone()[0]))
    checks.append(("duplicate member codes", conn.execute(
        "SELECT COUNT(*) FROM (SELECT member_code FROM person GROUP BY member_code HAVING COUNT(*) > 1)"
    ).fetchone()[0]))
    checks.append(("self relationships", conn.execute(
        "SELECT COUNT(*) FROM person_relationships WHERE person_id = related_person_id"
    ).fetchone()[0]))
    checks.append(("invalid relation types", conn.execute(
        "SELECT COUNT(*) FROM person_relationships r LEFT JOIN relation_types t ON t.code = r.relation_type "
        "WHERE t.code IS NULL"
    ).fetchone()[0]))

    print("Integrity checks (all must be 0):")
    for name, count in checks:
        print(f"  {name:<32} {count}")
    print("\nCanonical totals:")
    for t in ("person", "person_identifiers", "person_roles", "donations",
              "subscription_eligibility", "session_calendar", "session_attendance",
              "person_relationships", "person_documents", "policy_rules", "review_items"):
        print(f"  {t:<32} {conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]}")
    print("\nRole distribution:", [tuple(r) for r in conn.execute(
        "SELECT role_type, COUNT(*) FROM person_roles GROUP BY role_type ORDER BY COUNT(*) DESC"
    )])
    print("Document status:", [tuple(r) for r in conn.execute(
        "SELECT status, COUNT(*) FROM person_documents GROUP BY status ORDER BY COUNT(*) DESC"
    )])
    print("Review item types:", [tuple(r) for r in conn.execute(
        "SELECT item_type, COUNT(*) FROM review_items WHERE status='pending' GROUP BY item_type ORDER BY COUNT(*) DESC"
    )])
    conn.close()
    if any(count for _, count in checks):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
