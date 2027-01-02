"""Registry of local Phase 1 sources and their sheet layouts (paths stay outside git)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from .importer import SheetSpec

DEFAULT_LOCAL_ROOT = Path(r"G:\My Drive")
BASE_DIR = Path(__file__).resolve().parent.parent.parent


@dataclass
class SourceDef:
    code: str
    path: Path
    sheets: list[SheetSpec] = field(default_factory=list)
    zip_paths: list[Path] = field(default_factory=list)


def local_sources() -> dict[str, SourceDef]:
    root = Path(os.getenv("SUCT_DRIVE_ROOT", str(DEFAULT_LOCAL_ROOT)))
    base_dir = BASE_DIR
    members_dir = root / "Members List"
    zoom_dir = root / "ZoomSpecialSession"
    gdrive_dir = Path(os.getenv("SUCT_GDRIVE_DIR", str(base_dir / "googledrive")))

    sources = {
        "MASTER": SourceDef(
            code="MASTER",
            path=members_dir / "MemberDetailsMasterSheet_ThulirGurukulamVolunteerPattarai.xlsx",
            sheets=[
                SheetSpec("Member"),
                SheetSpec("Non Pattarai"),
                SheetSpec("New Members wo ID"),
                SheetSpec("Doubts", notes_only=True, highlight_reason="master_doubts"),
            ],
        ),
        "MEMBERS_LIST": SourceDef(
            code="MEMBERS_LIST",
            path=members_dir / "MembersList.xlsx",
            sheets=[
                SheetSpec("Summary", has_header=False),
                *[SheetSpec(f"Pattarai{i}") for i in range(1, 8)],
                SheetSpec("NonPattarai"),
                SheetSpec("Mounigal"),
                SheetSpec("TirunelveliSheetReference", header_row=2, yellow_highlight=True),
            ],
        ),
        "SBI_DONORS": SourceDef(
            code="SBI_DONORS",
            path=members_dir / "UNIQUE DONOR LIST_Apr2025.xlsx",
            sheets=[SheetSpec("DONOR NAME", header_row=3)],
        ),
        "ZOOM_SS": SourceDef(
            code="ZOOM_SS",
            path=zoom_dir / "Zoom_Special_Session.xlsx",
            sheets=[
                SheetSpec("Summary_2025", has_header=False),
                SheetSpec(" Summary_2026", has_header=False),
                SheetSpec("Planning_2026", header_row=2),
                SheetSpec("Pattarai-1234"),
                SheetSpec("Pattarai-5"),
                SheetSpec("Pattarai-6"),
                SheetSpec("Pattarai-7"),
                SheetSpec("Mouna Yogigal"),
                SheetSpec("Non Pattarai"),
                SheetSpec("Final List", has_header=False),
                SheetSpec("Exceptions", header_row=2, highlight_reason="exception"),
                SheetSpec("Planning_2025", header_row=2),
            ],
        ),
        "VOLUNTEERS": SourceDef(
            code="VOLUNTEERS",
            path=gdrive_dir / "Volunteers Database.xlsx",
            sheets=[
                SheetSpec("Magharagam Volunteers List", header_row=2),
                SheetSpec("Thulir IT Requirements Sheet", header_row=1),
                SheetSpec("IT Wing Sheet", header_row=1),
                SheetSpec("Volunteer Requirement", header_row=2, notes_only=True, highlight_reason="volunteer_requirement"),
            ],
        ),
        "FORM_IMAGES": SourceDef(
            code="FORM_IMAGES",
            path=gdrive_dir,
            zip_paths=sorted(gdrive_dir.glob("*.zip")),
        ),
    }
    return sources
