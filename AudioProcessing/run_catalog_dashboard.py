#!/usr/bin/env python3
r"""Run the local Audio Catalog dashboard (Phase 1).

Safe by default:
- Reads media files from configured HDD root; does NOT modify/delete media.
- Never writes inside the media root (D:\Ganesh anna).
- Backups are stored in configured backup folders.
"""

from pathlib import Path

from catalog_app.server import run_server


if __name__ == "__main__":
    base_dir = Path(__file__).resolve().parent
    run_server(base_dir=base_dir, host="127.0.0.1", port=8765)
