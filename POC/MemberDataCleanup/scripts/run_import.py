"""Stage local Excel sources into the canonical SQLite database (raw rows only).

    python scripts/run_import.py                 # all local sources
    python scripts/run_import.py MASTER ZOOM_SS   # selected source codes
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import get_connection, init_db, transaction
from backend.app.importer import (
    add_review_item,
    finish_batch,
    iter_excel_rows,
    iter_zip_rows,
    save_source_record,
    start_batch,
)
from backend.app.parsing import extract_form_id
from backend.app.source_config import local_sources


def import_source(conn, code: str) -> dict[str, int]:
    sources = local_sources()
    if code not in sources:
        raise SystemExit(f"Unknown source {code}. Available: {', '.join(sources)}")
    source = sources[code]
    if code == "FORM_IMAGES":
        if not source.zip_paths:
            print(f"[{code}] SKIP - no ZIP files found in {source.path}")
            return {"rows": 0, "notes": 0}
        rows = 0
        for zip_path in source.zip_paths:
            batch_id = start_batch(conn, code, zip_path.name, zip_path)
            for raw in iter_zip_rows(zip_path):
                form_id = extract_form_id(raw["FILE_NAME"])
                save_source_record(
                    conn, batch_id, code, raw["FOLDER"], raw,
                    external_key=form_id,
                )
                rows += 1
            count = conn.execute(
                "SELECT COUNT(*) FROM source_records WHERE import_batch_id = ?", (batch_id,)
            ).fetchone()[0]
            finish_batch(conn, batch_id, count)
            print(f"    {zip_path.name:<48} rows={count}")
        return {"rows": rows, "notes": 0}

    if not source.path.exists():
        print(f"[{code}] SKIP - file not found: {source.path}")
        return {"rows": 0, "notes": 0}

    batch_id = start_batch(conn, code, source.path.name, source.path)
    rows = notes = 0
    print(f"[{code}] {source.path.name}")
    for spec in source.sheets:
        count = 0
        note_count = 0
        for raw in iter_excel_rows(source.path, spec):
            if spec.notes_only:
                add_review_item(
                    conn,
                    spec.highlight_reason or "master_doubts",
                    {"text": raw["_notes"], "sheet": spec.name},
                )
                note_count += 1
            else:
                save_source_record(conn, batch_id, code, spec.name, raw)
                count += 1
        rows += count
        notes += note_count
        if count or note_count:
            print(f"    {spec.name:<28} rows={count:<5} notes={note_count}")
    finish_batch(conn, batch_id, rows)
    return {"rows": rows, "notes": notes}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", nargs="*", help="Source codes to import (default: all local sources)")
    args = parser.parse_args()

    init_db()
    conn = get_connection()
    try:
        codes = args.sources or list(local_sources())
        totals = {"rows": 0, "notes": 0}
        for code in codes:
            result = import_source(conn, code)
            totals["rows"] += result["rows"]
            totals["notes"] += result["notes"]
        with transaction(conn):
            pass
        print(f"\nStaged {totals['rows']} raw rows and {totals['notes']} note items.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
