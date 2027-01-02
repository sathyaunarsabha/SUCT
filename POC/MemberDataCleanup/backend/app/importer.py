"""Generic staged import framework: Excel reading, raw-row hashing, and provenance storage."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterator
from zipfile import ZipFile

from openpyxl import load_workbook
from openpyxl.cell.cell import Cell

from .database import transaction
from .normalize import clean_text, stable_hash

YELLOW_RGB = {"FFFFFF00", "FFFF9900"}


def is_yellow(cell: Cell) -> bool:
    fill = cell.fill
    if not fill or fill.patternType != "solid":
        return False
    rgb = getattr(fill.fgColor, "rgb", None)
    if isinstance(rgb, str):
        return rgb.upper() in YELLOW_RGB or rgb.upper().endswith("FFFF00")
    return False


@dataclass
class SheetSpec:
    name: str
    header_row: int = 1
    has_header: bool = True
    yellow_highlight: bool = False
    notes_only: bool = False          # free-text notes -> review_items, not person rows
    skip_row_prefixes: tuple[str, ...] = ("PATTARAI -", "PATTARAI-")
    highlight_reason: str | None = None


def iter_excel_rows(path: Path, spec: SheetSpec) -> Iterator[dict[str, Any]]:
    """Yield staged raw rows with yellow-cell annotations."""
    wb = load_workbook(path, data_only=True)
    try:
        if spec.name not in wb.sheetnames:
            raise ValueError(f"Sheet {spec.name!r} not found in {path.name}")
        ws = wb[spec.name]
        headers: dict[int, str] = {}
        if not spec.notes_only:
            if spec.has_header:
                for cell in ws[spec.header_row]:
                    label = clean_text(cell.value)
                    if label:
                        # Disambiguate duplicate headers by column letter
                        headers[cell.column] = label if label not in headers.values() else f"{label} [{cell.column_letter}]"
            else:
                headers = {cell.column: cell.column_letter for cell in ws[1]}

        first_data_row = spec.header_row + 1 if (spec.has_header and not spec.notes_only) else (1 if not spec.has_header else spec.header_row + 1)
        for row in ws.iter_rows(min_row=first_data_row):
            yellow_cols = [c.column_letter for c in row if spec.yellow_highlight and is_yellow(c)]
            values = {clean_text(c.value): clean_text(c.value) for c in row if spec.notes_only}
            if spec.notes_only:
                text = " | ".join(k for k in values if k)
                if text:
                    yield {
                        "_row_number": row[0].row,
                        "_notes": text,
                        "_highlight_reason": spec.highlight_reason,
                    }
                continue

            raw: dict[str, Any] = {}
            first_value = ""
            for cell in row:
                if cell.column in headers and cell.value is not None:
                    raw[headers[cell.column]] = cell.value
                    if not first_value:
                        first_value = clean_text(cell.value)
            if not raw or not any(clean_text(v) for v in raw.values()):
                continue
            if first_value.upper().startswith(spec.skip_row_prefixes):
                continue
            raw["_row_number"] = row[0].row
            if yellow_cols:
                raw["_yellow_columns"] = ",".join(yellow_cols)
            if spec.highlight_reason:
                raw["_highlight_reason"] = spec.highlight_reason
            elif spec.yellow_highlight and yellow_cols:
                raw["_highlight_reason"] = "yellow_cell_match"
            yield raw
    finally:
        wb.close()


def iter_zip_rows(path: Path) -> Iterator[dict[str, Any]]:
    """Yield one lightweight metadata row per form image/PDF inside a Google Drive ZIP."""
    with ZipFile(path) as zf:
        for idx, info in enumerate(zf.infolist(), start=1):
            if info.is_dir() or info.file_size == 0:
                continue
            folder = str(Path(info.filename).parent).replace("\\", "/")
            file_name = Path(info.filename).name
            yield {
                "_row_number": idx,
                "FILE_NAME": file_name,
                "FOLDER": folder,
                "ARCHIVE": path.name,
                "FILE_SIZE": info.file_size,
                "CRC": f"{info.CRC:08x}",
            }


def start_batch(conn, source_code: str, file_name: str, file_path: Path) -> int:
    with transaction(conn):
        cur = conn.execute(
            "INSERT INTO import_batches (source_code, file_name, file_path) VALUES (?, ?, ?)",
            (source_code, file_name, str(file_path)),
        )
        return int(cur.lastrowid)


def finish_batch(conn, batch_id: int, row_count: int, status: str = "completed") -> None:
    with transaction(conn):
        conn.execute(
            "UPDATE import_batches SET row_count = ?, status = ? WHERE id = ?",
            (row_count, status, batch_id),
        )


def save_source_record(
    conn,
    batch_id: int,
    source_code: str,
    sheet_name: str,
    raw: dict[str, Any],
    external_key: str | None = None,
) -> int:
    """Store a raw row with content hash; unchanged re-imports reuse the existing linked record."""
    row_number = int(raw.get("_row_number", 0))
    content_hash = stable_hash({k: v for k, v in raw.items() if not k.startswith("_row_number")})
    if external_key is None:
        external_key = next(
            (clean_text(raw.get(k)) for k in ("SUS ID No.", "ID.No", "ID.NO", "ID.No. (SUST)", "ID", "mbr_id", "mbr_appln_id", "gklm_id") if raw.get(k)),
            None,
        )
    highlight_reason = raw.get("_highlight_reason")

    with transaction(conn):
        existing = conn.execute(
            """SELECT id FROM source_records
               WHERE source_code = ? AND sheet_name = ? AND row_number = ? AND content_hash = ?
               ORDER BY id LIMIT 1""",
            (source_code, sheet_name, row_number, content_hash),
        ).fetchone()
        if existing:
            return int(existing["id"])
        # Detached/ignored rows must stay ignored even if the raw sheet is edited slightly.
        ignored = conn.execute(
            """SELECT id FROM source_records
               WHERE source_code = ? AND sheet_name = ? AND row_number = ?
                 AND COALESCE(ignored, 0) = 1
               ORDER BY id LIMIT 1""",
            (source_code, sheet_name, row_number),
        ).fetchone()
        if ignored:
            return int(ignored["id"])

        cur = conn.execute(
            """INSERT INTO source_records
               (import_batch_id, source_code, sheet_name, row_number, external_key,
                raw_json, content_hash, link_status, highlight_reason)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'needs_review', ?)""",
            (
                batch_id,
                source_code,
                sheet_name,
                row_number,
                external_key,
                json.dumps(raw, default=str, ensure_ascii=False),
                content_hash,
                highlight_reason,
            ),
        )
        return int(cur.lastrowid)


def add_review_item(conn, item_type: str, payload: dict[str, Any], source_record_id: int | None = None) -> int:
    payload_json = json.dumps(payload, default=str, ensure_ascii=False)
    with transaction(conn):
        existing = conn.execute(
            "SELECT id FROM review_items WHERE item_type = ? AND payload_json = ? LIMIT 1",
            (item_type, payload_json),
        ).fetchone()
        if existing:
            return int(existing["id"])
        cur = conn.execute(
            "INSERT INTO review_items (item_type, source_record_id, payload_json) VALUES (?, ?, ?)",
            (item_type, source_record_id, payload_json),
        )
        return int(cur.lastrowid)
