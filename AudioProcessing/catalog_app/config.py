import json
import os
from pathlib import Path
from typing import Any

DEFAULT_CONFIG: dict[str, Any] = {
    "version": 1,
    "disk": {
        "label": "Ganesh anna",
        "hdd_root": r"D:\Ganesh anna",
        "signature_folder": r"D:\_SathguruCatalog",
        "signature_file_name": "disk_signature.json",
        "expected_disk_id": "",
        "last_known_root": r"D:\Ganesh anna",
    },
    "obsidian": {
        "vault_path": r"C:\Rakesh\AudioWorks\Obsidian\SathguruTKS",
        "backup_dir": r"C:\Rakesh\AudioWorks\Obsidian\backups",
        "notes_subfolder": "AudioCatalog",
        "managed_block_marker": "audio-catalog-managed",
    },
    "catalog": {
        "db_path": "catalog/catalog.db",
        "backup_dir": "catalog/backups",
        "reports_dir": "catalog/reports",
        "scans_dir": "catalog/scans",
        "logs_dir": "catalog/logs",
    },
    "backups": {
        "catalog_auto_enabled": True,
        "catalog_interval_minutes": 30,
        "catalog_keep_last": 20,
        "obsidian_keep_last": 20,
        "zip_backups": True,
        "backup_before_import_apply": True,
        "backup_before_obsidian_apply": True,
    },
    "safety": {
        "media_root_read_only": True,
        "never_write_inside_media_root": True,
        "preview_before_apply": True,
    },
    "import_sources": {
        "excel_path": "imports/Sathguru TKS Audio_Tagging Database.xlsx",
        "text_tag_sources": [
            r"C:\Users\rakes\OneDrive\Sathguru TKS Database\ToFeedAyyaZoom",
            r"C:\Users\rakes\OneDrive\Sathguru TKS Database\Thilagavathy work Scanned\To feed_tag",
        ],
        "ignore_paths": ["MeditationsExtracted"],
    },
    "status_taxonomy": {
        "tagging_status": {"type": "single", "values": ["DVF", "Video", "Unknown format", "Noise", "To Allocate", "Allocated", "To Tag", "Complete", "Not Required"]},
        "full_text": {"type": "single", "values": ["Yes", "No", "Partial", "Unknown"]},
        "other_status": {"type": "multi", "values": ["Duplicate", "ReleasedToPublic", "ShortClipDone", "Categorized"]},
        "backup_status": {"type": "single", "values": ["Pending", "Auto Done", "Manual Done"]},
        "ganesh_sync_status": {"type": "single", "values": ["Not Applicable", "To Sync", "Received From Ganesh", "Synced"]},
        "noise_improvement_status": {"type": "single", "values": ["Not Assessed", "Not Needed", "Needs Improvement", "Improved", "Failed"]},
        "noise_improvement_method": {"type": "single_or_custom", "values": ["None", "Manual - Audacity", "Manual - Other", "AI - RNNoise", "AI - VoiceFixer", "AI - Other"]},
    },
}


def deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    out = dict(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = deep_merge(out[k], v)
        else:
            out[k] = v
    return out


def load_config(base_dir: Path) -> dict[str, Any]:
    path = base_dir / "catalog" / "config.json"
    config = json.loads(json.dumps(DEFAULT_CONFIG))
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                config = deep_merge(config, data)
        except Exception:
            # Keep defaults; UI can show error.
            config["_config_load_error"] = f"Failed to parse {path}"
    config["_config_path"] = str(path)
    config["_base_dir"] = str(base_dir)
    return config


def save_config(base_dir: Path, config: dict[str, Any]) -> Path:
    path = base_dir / "catalog" / "config.json"
    to_save = {k: v for k, v in config.items() if not k.startswith("_")}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(to_save, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def resolve_path(base_dir: Path, value: str) -> Path:
    p = Path(value)
    if p.is_absolute():
        return p
    return (base_dir / p).resolve()
