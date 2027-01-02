"""Inspect Google Drive volunteer sheet layout and form image filenames (local diagnostic)."""

from __future__ import annotations

import sys
from pathlib import Path
from zipfile import ZipFile

from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def show_volunteers() -> None:
    wb = load_workbook("googledrive/Volunteers Database.xlsx", data_only=True)
    ws = wb["IT Wing Sheet"]
    print("=== IT Wing Sheet (non-empty cells, first 80 rows) ===")
    for row in ws.iter_rows(min_row=1, max_row=80):
        cells = [(c.column_letter, str(c.value)[:45]) for c in row if c.value is not None and str(c.value).strip()]
        if cells:
            print(f"  r{row[0].row}: {cells}")


def show_forms() -> None:
    print("\n=== Form image filenames ===")
    for p in sorted(Path("googledrive").glob("*.zip")):
        with ZipFile(p) as zf:
            names = [n for n in zf.namelist() if not n.endswith("/")]
            print(f"--- {p.name} ({len(names)}) ---")
            for n in names:
                print(" ", n)


if __name__ == "__main__":
    show_volunteers()
    show_forms()
