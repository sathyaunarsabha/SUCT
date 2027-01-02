"""Print sheet names, dimensions, and header rows of Excel workbooks (no personal data values)."""

from __future__ import annotations

import sys
from pathlib import Path

from openpyxl import load_workbook


def inspect(path: Path, max_header_rows: int = 3, max_cols: int = 40) -> None:
    print(f"\n=== {path.name} ({path}) ===")
    wb = load_workbook(path, read_only=True, data_only=True)
    for sheet in wb.worksheets:
        rows = []
        for row in sheet.iter_rows(min_row=1, max_row=max_header_rows, max_col=max_cols, values_only=True):
            rows.append([str(v).strip() if v is not None else "" for v in row])
        width = len(rows[0]) if rows else 0
        # Trim trailing empty columns across header rows
        while width > 0 and all(not (r[width - 1] if width - 1 < len(r) else "") for r in rows):
            width -= 1
        print(f"\n  Sheet: {sheet.title!r} | rows={sheet.max_row} cols={sheet.max_column}")
        for idx, row in enumerate(rows, start=1):
            cells = [f"{i + 1}:{row[i][:60]}" for i in range(min(width, len(row))) if row[i]]
            if cells:
                print(f"    row {idx}: " + " | ".join(cells))
    wb.close()


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        inspect(Path(arg))
