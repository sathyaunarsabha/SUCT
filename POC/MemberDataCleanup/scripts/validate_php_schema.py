"""Validate the shared PHP SQL DDL against the MySQL linker's expected columns.

Reads DDL only (CREATE TABLE blocks); never prints or copies row data.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.mysql_link import PHP_EXPECTED_COLUMNS, PHP_TABLES

DEFAULT_DDL = Path(__file__).resolve().parent.parent / "php_app_sqlschema" / "02-sus_test.sql"
CREATE_RE = re.compile(r"CREATE TABLE `([^`]+)`\s*\((.*?)\)\s*ENGINE=", re.S | re.I)
COLUMN_RE = re.compile(r"^\s*`([^`]+)`\s+", re.M)


def parse_tables(ddl: str) -> dict[str, set[str]]:
    return {
        name: set(COLUMN_RE.findall(body))
        for name, body in CREATE_RE.findall(ddl)
    }


def main() -> None:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DDL
    if not path.exists():
        raise SystemExit(f"DDL not found: {path}")
    tables = parse_tables(path.read_text(encoding="utf-8", errors="replace"))
    print(f"PHP DDL: {path.name} — {len(tables)} tables")
    print("\nAdapter <-> PHP table mapping:")
    for code, table in PHP_TABLES.items():
        print(f"  {code:<26} -> {table:<30} {'OK' if table in tables else 'MISSING'}")
    missing = []
    print("\nExpected columns check:")
    for table, cols in PHP_EXPECTED_COLUMNS.items():
        actual = tables.get(table, set())
        absent = sorted(set(cols) - actual)
        if absent:
            missing.append((table, absent))
            print(f"  {table}: MISSING {absent}")
        else:
            print(f"  {table}: all {len(cols)} columns present")
    print("\nOther PHP tables (operational / Phase 2, not person identity):")
    mapped = set(PHP_TABLES.values())
    for name in sorted(tables):
        if name not in mapped:
            print(f"  {name:<32} ({len(tables[name])} cols)")
    if missing or any(t not in tables for t in PHP_TABLES.values()):
        raise SystemExit(1)
    print("\nResult: PHP schema is compatible with the canonical linker.")


if __name__ == "__main__":
    main()
