"""Local configuration for the Phase 1 member data cleanup tool."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
RAW_DIR = Path(os.getenv("RAW_DIR", str(DATA_DIR / "raw")))
DB_PATH = Path(os.getenv("MEMBER_DB_PATH", str(DATA_DIR / "member_cleanup.db")))
GDRIVE_DIR = Path(os.getenv("SUCT_GDRIVE_DIR", str(BASE_DIR / "googledrive")))
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
