#!/usr/bin/env python3
"""Discover audio/media files under a root folder and write a JSON manifest.

Read-only: this script does not modify, move, rename, or transcribe files.

Usage:
  python scripts/discover_audio_files.py --root "D:\\Recordings" --output manifests/audio_manifest.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

AUDIO_EXTENSIONS = {
    ".aac",
    ".flac",
    ".m4a",
    ".mkv",
    ".mov",
    ".mp3",
    ".mp4",
    ".ogg",
    ".opus",
    ".wav",
    ".webm",
    ".wma",
}


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def stable_file_id(relative_path: str) -> str:
    normalized = relative_path.replace("\\", "/").lower()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]


def safe_stat(path: Path) -> os.stat_result | None:
    try:
        return path.stat()
    except OSError:
        return None


def discover_files(root: Path, follow_symlinks: bool = False) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    files: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    for dirpath, dirnames, filenames in os.walk(root, followlinks=follow_symlinks):
        dirnames.sort(key=str.lower)
        filenames.sort(key=str.lower)

        for name in filenames:
            path = Path(dirpath) / name
            if path.suffix.lower() not in AUDIO_EXTENSIONS:
                continue

            stat = safe_stat(path)
            if stat is None:
                errors.append({"path": str(path), "error": "stat_failed"})
                continue

            try:
                relative_path = str(path.relative_to(root))
            except ValueError:
                relative_path = name

            files.append(
                {
                    "id": stable_file_id(relative_path),
                    "file_name": name,
                    "extension": path.suffix.lower(),
                    "path": str(path),
                    "relative_path": relative_path,
                    "size_bytes": stat.st_size,
                    "modified_at": datetime.fromtimestamp(stat.st_mtime, timezone.utc)
                    .replace(microsecond=0)
                    .isoformat(),
                    "status": "discovered",
                }
            )

    files.sort(key=lambda item: item["relative_path"].lower())
    return files, errors


def build_manifest(root: Path, follow_symlinks: bool = False) -> dict[str, Any]:
    files, errors = discover_files(root, follow_symlinks=follow_symlinks)
    extension_counts: dict[str, int] = {}
    total_bytes = 0
    for item in files:
        extension_counts[item["extension"]] = extension_counts.get(item["extension"], 0) + 1
        total_bytes += int(item["size_bytes"])

    return {
        "schema_version": 1,
        "type": "audio-discovery-manifest",
        "generated_at": utc_now(),
        "root": str(root),
        "root_exists": root.exists(),
        "follow_symlinks": follow_symlinks,
        "summary": {
            "file_count": len(files),
            "total_bytes": total_bytes,
            "extensions": dict(sorted(extension_counts.items())),
            "error_count": len(errors),
        },
        "files": files,
        "errors": errors,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Discover audio files and write a JSON manifest.")
    parser.add_argument("--root", required=True, help="Root folder to scan recursively.")
    parser.add_argument(
        "--output",
        default="manifests/audio_manifest.json",
        help="Output JSON manifest path (default: manifests/audio_manifest.json).",
    )
    parser.add_argument(
        "--follow-symlinks",
        action="store_true",
        help="Follow directory symlinks/junctions while scanning.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    root = Path(args.root).expanduser()
    if not root.exists():
        print(f"ERROR: root folder does not exist: {root}")
        return 2
    if not root.is_dir():
        print(f"ERROR: root path is not a directory: {root}")
        return 2

    output = Path(args.output).expanduser()
    if not output.is_absolute():
        output = Path.cwd() / output
    output.parent.mkdir(parents=True, exist_ok=True)

    manifest = build_manifest(root.resolve(), follow_symlinks=args.follow_symlinks)
    output.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    summary = manifest["summary"]
    print(f"Scanned: {manifest['root']}")
    print(f"Manifest: {output}")
    print(f"Files: {summary['file_count']}")
    print(f"Total bytes: {summary['total_bytes']}")
    print(f"Extensions: {summary['extensions']}")
    if summary["error_count"]:
        print(f"Errors: {summary['error_count']} (see manifest.errors)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
