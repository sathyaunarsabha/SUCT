import json
import os
import string
from datetime import datetime
from pathlib import Path
from typing import Any


def _now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def signature_path(config: dict[str, Any]) -> Path:
    folder = Path(config["disk"]["signature_folder"])
    name = config["disk"].get("signature_file_name") or "disk_signature.json"
    return folder / name


def load_signature(config: dict[str, Any]) -> dict[str, Any]:
    p = signature_path(config)
    result = {"path": str(p), "exists": p.exists(), "valid": False, "data": None, "error": None}
    if not p.exists():
        return result
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        result["data"] = data
        result["valid"] = isinstance(data, dict) and bool(data.get("disk_id"))
    except Exception as e:
        result["error"] = str(e)
    return result


def check_disk(config: dict[str, Any]) -> dict[str, Any]:
    cfg = config["disk"]
    root = Path(cfg.get("hdd_root") or "")
    last_known = Path(cfg.get("last_known_root") or "")
    sig = load_signature(config)
    expected = (cfg.get("expected_disk_id") or "").strip()
    actual_sig_id = ((sig.get("data") or {}).get("disk_id") if isinstance(sig.get("data"), dict) else None)

    # Try to locate signature on mounted drives if configured root missing.
    located_root = None
    if root.exists():
        located_root = str(root)
    elif last_known.exists():
        located_root = str(last_known)
    else:
        # Scan drive letters for signature folder/file match (read-only).
        sig_name = cfg.get("signature_file_name") or "disk_signature.json"
        sig_folder_name = Path(cfg.get("signature_folder") or r"D:\_SathguruCatalog").name
        for letter in string.ascii_uppercase:
            drive = Path(f"{letter}:\\")
            if not drive.exists():
                continue
            candidate = drive / sig_folder_name / sig_name
            if candidate.exists():
                try:
                    data = json.loads(candidate.read_text(encoding="utf-8"))
                    if not expected or data.get("disk_id") == expected:
                        # also check if media root exists on same drive
                        media_name = Path(cfg.get("hdd_root") or "Ganesh anna").name
                        media_candidate = drive / media_name
                        located_root = str(media_candidate) if media_candidate.exists() else str(drive)
                        sig = {"path": str(candidate), "exists": True, "valid": bool(data.get("disk_id")), "data": data, "error": None}
                        break
                except Exception:
                    continue

    root_exists = Path(located_root).exists() if located_root else root.exists()
    return {
        "configured_root": str(root),
        "last_known_root": str(last_known),
        "located_root": located_root,
        "root_exists": root_exists,
        "signature": sig,
        "expected_disk_id": expected,
        "signature_disk_id": actual_sig_id,
        "signature_matches": bool(expected) and expected == actual_sig_id,
        "media_root_read_only_rule": True,
        "note": "No files are written inside the media root. Signature lives in signature_folder on D:.",
    }


def create_signature_file(config: dict[str, Any], disk_id: str | None = None) -> dict[str, Any]:
    """Create signature file in configured signature folder (outside media root)."""
    root = Path(config["disk"].get("hdd_root") or "")
    sig_folder = Path(config["disk"]["signature_folder"])
    sig_p = signature_path(config)

    # Safety: never write inside media root.
    try:
        root_resolved = root.resolve()
        sig_resolved = sig_p.resolve()
        if str(sig_resolved).lower().startswith(str(root_resolved).lower().rstrip("\\") + "\\"):
            return {"ok": False, "message": "Refused: signature path is inside media root.", "path": str(sig_p)}
    except Exception:
        pass

    sig_folder.mkdir(parents=True, exist_ok=True)
    if not disk_id:
        import uuid
        disk_id = str(uuid.uuid4())
    data = {
        "disk_id": disk_id,
        "label": config["disk"].get("label", ""),
        "media_root_name": root.name,
        "created_at": _now_iso(),
        "notes": "Sathguru catalog disk signature. Safe to keep; not media content."
    }
    sig_p.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"ok": True, "message": "Signature file created.", "path": str(sig_p), "data": data}
