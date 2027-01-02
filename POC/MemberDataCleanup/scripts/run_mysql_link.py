"""Stage and link Thulir / Gurukulam / PHP `sus_test` rows to canonical persons.

    # Recommended: read the 6 person/payment/visitor tables from PHP MySQL via .env
    python scripts/run_mysql_link.py --php-schema

    # Or export those tables locally to a JSON file (git-ignored) and link
    python scripts/run_mysql_link.py --input-json data/mysql_export.json

    # Legacy generic export (MYSQL_THULIR / MYSQL_GURUKULAM)
    python scripts/run_mysql_link.py --live

JSON format for PHP exports:
    {"PHP_MEMBER_DETAILS": [{...}], "PHP_THULIR_APPLICATION": [{...}], ...}
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection, init_db, transaction
from backend.app.mysql_link import (
    PHP_SOURCE_CODES,
    MySQLConfig,
    fetch_mysql_rows,
    fetch_php_rows,
    link_mysql_rows,
    stage_mysql_rows,
)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--php-schema", action="store_true", help="Read the 6 PHP sus_test tables using .env")
    group.add_argument("--input-json", type=Path, help="Local JSON export of MySQL rows")
    group.add_argument("--live", action="store_true", help="Read generic Thulir/Gurukulam tables using .env")
    parser.add_argument("--min-score", type=float, default=70.0)
    args = parser.parse_args()

    init_db()
    conn = get_connection()
    try:
        if args.php_schema:
            data = fetch_php_rows(MySQLConfig.from_env())
            codes = PHP_SOURCE_CODES
        elif args.input_json:
            data = json.loads(args.input_json.read_text(encoding="utf-8"))
            codes = tuple(c for c in data if c in PHP_SOURCE_CODES or c in ("MYSQL_THULIR", "MYSQL_GURUKULAM"))
        else:
            cfg = MySQLConfig.from_env()
            data = {
                "MYSQL_THULIR": fetch_mysql_rows(cfg, "MYSQL_THULIR"),
                "MYSQL_GURUKULAM": fetch_mysql_rows(cfg, "MYSQL_GURUKULAM"),
            }
            codes = ("MYSQL_THULIR", "MYSQL_GURUKULAM")
        with transaction(conn):
            for code in codes:
                rows = data.get(code, [])
                staged = stage_mysql_rows(
                    conn, code, rows,
                    label=args.input_json.name if args.input_json else "php_mysql",
                )
                print(f"[{code}] staged={staged}")
        print("Link results:", link_mysql_rows(conn, min_score=args.min_score))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
