"""Populate canonical roles, attendance, donations, relationships, documents and rules."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.database import init_db
from backend.app.enrichment import run_enrichment


def main() -> None:
    init_db()
    result = run_enrichment()
    print("M5 enrichment complete:")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
