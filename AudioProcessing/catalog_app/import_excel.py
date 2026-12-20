import json
import re
from collections import Counter
from pathlib import Path
from typing import Any
from zipfile import ZipFile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def _cell_value(cell: ET.Element, shared: list[str]) -> str:
    t = cell.attrib.get("t")
    v = cell.find("m:v", NS)
    if v is None:
        is_el = cell.find("m:is", NS)
        if is_el is not None:
            t_el = is_el.find(".//m:t", NS)
            return (t_el.text if t_el is not None and t_el.text else "")
        return ""
    val = v.text or ""
    if t == "s":
        idx = int(val)
        return shared[idx] if idx < len(shared) else val
    if t == "b":
        return "Yes" if val == "1" else "No"
    return val


def _load_shared(z: ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    out = []
    for si in root.findall(".//m:si", NS):
        texts = []
        for t in si.findall(".//m:t", NS):
            texts.append(t.text or "")
        out.append("".join(texts))
    return out


def _style_maps(z: ZipFile):
    styles = ET.fromstring(z.read("xl/styles.xml"))
    fonts = styles.find("m:fonts", NS).findall("m:font", NS)
    fills = styles.find("m:fills", NS).findall("m:fill", NS)
    xfs = styles.find("m:cellXfs", NS).findall("m:xf", NS)

    def font_color(style_idx: str | None):
        if style_idx is None:
            return None
        xf = xfs[int(style_idx)]
        fi = int(xf.attrib.get("fontId", "0"))
        color = fonts[fi].find("m:color", NS)
        return dict(color.attrib) if color is not None else None

    def fill_color(style_idx: str | None):
        if style_idx is None:
            return None
        xf = xfs[int(style_idx)]
        fill_id = int(xf.attrib.get("fillId", "0"))
        if 0 <= fill_id < len(fills):
            pat = fills[fill_id].find("m:patternFill", NS)
            if pat is not None:
                fg = pat.find("m:fgColor", NS)
                return dict(fg.attrib) if fg is not None else None
        return None

    return font_color, fill_color


def _norm_status(value: str) -> str:
    v = (value or "").strip()
    if not v:
        return ""
    low = v.lower()
    mapping = {
        "to tag": "To Tag",
        "to allocate": "To Allocate",
        "complete": "Complete",
        "allocated": "Allocated",
        "dvf": "DVF",
        "video": "Video",
        "noise": "Noise",
        "unknown format": "Unknown format",
    }
    return mapping.get(low, v)


def parse_excel(path: Path, max_rows: int | None = None) -> dict[str, Any]:
    if not path.exists():
        return {"ok": False, "error": f"File not found: {path}", "path": str(path)}

    with ZipFile(path) as z:
        shared = _load_shared(z)
        font_color, fill_color = _style_maps(z)
        # workbook sheets
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        sheets = []
        for sh in wb.find("m:sheets", NS).findall("m:sheet", NS):
            sheets.append(sh.attrib.get("name"))
        # main sheet
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows = sheet.find("m:sheetData", NS).findall("m:row", NS)

    headers = []
    parsed_rows = []
    green = orange = yellow = 0
    conflicts = []
    status_counts = Counter()

    for i, row in enumerate(rows):
        row_num = int(row.attrib.get("r", str(i + 1)))
        vals: dict[str, str] = {}
        row_font_colors = []
        row_fill_colors = []
        for cell in row.findall("m:c", NS):
            ref = cell.attrib.get("r", "")
            m = re.match(r"([A-Z]+)", ref)
            col = m.group(1) if m else ""
            sidx = cell.attrib.get("s")
            vals[col] = _cell_value(cell, shared)
            fc = font_color(sidx)
            fl = fill_color(sidx)
            if fc:
                row_font_colors.append(fc)
            if fl:
                row_fill_colors.append(fl)

        if i == 0:
            headers = [vals.get(c, "") for c in ["A", "B", "C", "D", "E", "F", "G", "H", "I"]]
            continue

        has_green = any((c.get("rgb") in ("FF18A841", "FF6AA84F")) for c in row_font_colors)
        has_orange = any((c.get("rgb") == "FFE59E25") for c in row_font_colors)
        has_yellow = any((c.get("rgb") in ("FFFFD966", "FFFFE599", "FFFFF2CC", "FFFFEF9E")) for c in row_fill_colors)

        tagging_status = _norm_status(vals.get("F", ""))
        if tagging_status:
            status_counts[tagging_status] += 1

        suggested = ""
        conflict = ""
        if has_orange:
            orange += 1
            suggested = "To Allocate"
            if tagging_status and tagging_status != "To Allocate":
                conflict = f"Orange row but status is '{tagging_status}'"
        if has_green:
            green += 1
            suggested = "Complete"
            if tagging_status and tagging_status != "Complete":
                conflict = f"Green row but status is '{tagging_status}' (expected Complete)"
        if has_yellow:
            yellow += 1
            if not suggested:
                suggested = "To Tag"
            if tagging_status and tagging_status not in ("", "To Tag"):
                # yellow means tagged but not added to obsidian; status may be Complete in some cases - flag
                conflict = (conflict + "; " if conflict else "") + f"Yellow row but status is '{tagging_status}' (review: may be To Tag / needs Obsidian sync)"

        item = {
            "row_number": row_num,
            "parent_folder": vals.get("A", ""),
            "sub_folder": vals.get("B", ""),
            "file": vals.get("C", ""),
            "person": vals.get("D", ""),
            "full_text": vals.get("E", ""),
            "tagging_status": vals.get("F", ""),
            "other_status": vals.get("G", ""),
            "backup_status": vals.get("H", ""),
            "ganesh_sync_status": vals.get("I", ""),
            "detected_green": has_green,
            "detected_orange": has_orange,
            "detected_yellow": has_yellow,
            "suggested_tagging_status": suggested,
            "conflict": conflict,
        }
        if conflict:
            conflicts.append(item)
        # keep non-empty rows or rows with style markers
        has_content = any((vals.get(k) or "").strip() for k in ["A","B","C","D","E","F","G","H","I"])
        if has_content or has_green or has_orange or has_yellow:
            parsed_rows.append(item)

        if max_rows and len(parsed_rows) >= max_rows:
            # continue counting but don't store more
            pass

    # limit stored rows for preview payload
    preview_rows = parsed_rows[:200]
    return {
        "ok": True,
        "path": str(path),
        "sheets": sheets,
        "headers": headers,
        "total_sheet_rows": len(rows),
        "data_rows_parsed": len(parsed_rows),
        "green_rows": green,
        "orange_rows": orange,
        "yellow_rows": yellow,
        "conflicts_count": len(conflicts),
        "conflicts": conflicts[:100],
        "status_counts": dict(status_counts),
        "preview_rows": preview_rows,
        "notes": [
            "Preview only. No catalog changes applied.",
            "Green font => suggested Complete; conflicts are flagged when Tagging status differs.",
            "Orange font => suggested To Allocate.",
            "Yellow fill => suggested To Tag / needs Obsidian sync; ambiguous rows flagged for review.",
            "Rows may contain multiple folder paths/newline-separated entries and require mapping review before apply.",
        ],
    }
