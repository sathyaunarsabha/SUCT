import json
import os
import shutil
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

from .config import resolve_path
from .db import connect


def _ts() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _zip_dir(source_dir: Path, zip_path: Path) -> None:
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for root, dirs, files in os.walk(source_dir):
            # Skip common noisy dirs
            dirs[:] = [d for d in dirs if d.lower() not in {".obsidian", ".git"} or zip_path.parent.name == "backups"]
            for name in files:
                full = Path(root) / name
                rel = full.relative_to(source_dir)
                try:
                    z.write(full, arcname=str(rel))
                except Exception:
                    # Best-effort backup; unreadable files are skipped.
                    pass


def _record_backup(base_dir: Path, config: dict[str, Any], target: str, path: Path, kind: str, status: str, notes: str = "") -> None:
    db_path = resolve_path(base_dir, config["catalog"]["db_path"])
    conn = connect(db_path)
    try:
        size = path.stat().st_size if path.exists() and path.is_file() else None
        conn.execute(
            "INSERT INTO backups(target, path, created_at, size_bytes, kind, status, notes) VALUES (?,?,?,?,?,?,?)",
            (target, str(path), _now_iso(), size, kind, status, notes),
        )
        conn.commit()
    finally:
        conn.close()


def _prune_backups(backup_dir: Path, keep_last: int, prefix: str) -> None:
    if keep_last <= 0:
        return
    files = sorted([p for p in backup_dir.glob(f"{prefix}*") if p.is_file()], key=lambda p: p.stat().st_mtime, reverse=True)
    for old in files[keep_last:]:
        try:
            old.unlink()
        except Exception:
            pass


def backup_catalog(base_dir: Path, config: dict[str, Any], reason: str = "manual") -> dict[str, Any]:
    db_path = resolve_path(base_dir, config["catalog"]["db_path"])
    backup_dir = resolve_path(base_dir, config["catalog"]["backup_dir"])
    backup_dir.mkdir(parents=True, exist_ok=True)
    keep_last = int(config["backups"].get("catalog_keep_last", 20))
    zip_backups = bool(config["backups"].get("zip_backups", True))
    ts = _ts()
    ext = "zip" if zip_backups else "db"
    out = backup_dir / f"catalog-{ts}.{ext}"
    notes = f"reason={reason}"

    # Ensure DB exists
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if not db_path.exists():
        # create empty marker by copying nothing; just record
        out.write_text("catalog db missing at backup time", encoding="utf-8")
        _record_backup(base_dir, config, "catalog", out, "marker", "warning", notes + ";db_missing")
        return {"ok": False, "target": "catalog", "path": str(out), "message": "Catalog DB not found; marker created."}

    if zip_backups:
        with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as z:
            z.write(db_path, arcname=db_path.name)
            # include config for portability
            cfg = base_dir / "catalog" / "config.json"
            if cfg.exists():
                z.write(cfg, arcname="config.json")
    else:
        shutil.copy2(db_path, out)

    _record_backup(base_dir, config, "catalog", out, "zip" if zip_backups else "file", "ok", notes)
    _prune_backups(backup_dir, keep_last, "catalog-")
    return {"ok": True, "target": "catalog", "path": str(out), "message": "Catalog backup created."}


def backup_obsidian(base_dir: Path, config: dict[str, Any], reason: str = "manual") -> dict[str, Any]:
    vault = Path(config["obsidian"]["vault_path"])
    backup_dir = Path(config["obsidian"]["backup_dir"])
    keep_last = int(config["backups"].get("obsidian_keep_last", 20))
    zip_backups = bool(config["backups"].get("zip_backups", True))
    notes = f"reason={reason};vault={vault}"

    if not vault.exists():
        backup_dir.mkdir(parents=True, exist_ok=True)
        out = backup_dir / f"obsidian-missing-{_ts()}.txt"
        out.write_text(f"Obsidian vault not found: {vault}\n", encoding="utf-8")
        _record_backup(base_dir, config, "obsidian", out, "marker", "warning", notes)
        return {"ok": False, "target": "obsidian", "path": str(out), "message": f"Vault not found: {vault}"}

    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = _ts()
    if zip_backups:
        out = backup_dir / f"obsidian-vault-{ts}.zip"
        _zip_dir(vault, out)
    else:
        out = backup_dir / f"obsidian-vault-{ts}"
        shutil.copytree(vault, out)
    _record_backup(base_dir, config, "obsidian", out, "zip" if zip_backups else "dir", "ok", notes)
    _prune_backups(backup_dir, keep_last, "obsidian-vault-")
    return {"ok": True, "target": "obsidian", "path": str(out), "message": "Obsidian backup created."}


def list_backups(base_dir: Path, config: dict[str, Any], limit: int = 200) -> list[dict[str, Any]]:
    db_path = resolve_path(base_dir, config["catalog"]["db_path"])
    conn = connect(db_path)
    try:
        rows = conn.execute("SELECT * FROM backups ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        items = [dict(r) for r in rows]
        for item in items:
            p = Path(item["path"])
            item["exists"] = p.exists()
            if item.get("size_bytes") is None and p.exists() and p.is_file():
                item["size_bytes"] = p.stat().st_size
        return items
    finally:
        conn.close()
