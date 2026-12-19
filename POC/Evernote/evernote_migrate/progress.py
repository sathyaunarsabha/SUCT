from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from .state import utcnow

STATUSES = ("done", "pending", "failed", "skipped")


def _elapsed_seconds(state: dict[str, Any]) -> float:
    try:
        start = datetime.fromisoformat(state["started_at"])
    except (KeyError, ValueError, TypeError):
        return 0.0
    return max(0.0, (datetime.now(timezone.utc) - start).total_seconds())


def derive(manifest: dict[str, Any], state: dict[str, Any]) -> dict[str, Any]:
    notes_in_manifest = manifest.get("notes", {})
    note_states = state.get("notes", {})

    def buckets(items: list[str]) -> dict[str, int]:
        counts = {name: 0 for name in STATUSES}
        for guid in items:
            status = note_states.get(guid, {}).get("status", "pending")
            counts[status] = counts.get(status, 0) + 1
        return counts

    all_guids = list(notes_in_manifest)
    stacks: dict[str, dict[str, Any]] = {}
    notebooks: dict[str, dict[str, Any]] = {}
    for guid, note in notes_in_manifest.items():
        stack = note.get("stack") or "(no stack)"
        notebook = note.get("notebook") or "(unnamed)"
        stacks.setdefault(stack, {"guids": [], "notebooks": set()})
        stacks[stack]["guids"].append(guid)
        stacks[stack]["notebooks"].add(notebook)
        notebooks.setdefault(notebook, {"guids": [], "stack": stack})
        notebooks[notebook]["guids"].append(guid)

    stack_rows = []
    for name, info in sorted(stacks.items()):
        row = {"name": name, "notebooks": len(info["notebooks"]), **buckets(info["guids"])}
        row["total"] = len(info["guids"])
        stack_rows.append(row)

    notebook_rows = []
    for name, info in sorted(notebooks.items()):
        row = {"name": name, "stack": info["stack"], **buckets(info["guids"])}
        row["total"] = len(info["guids"])
        notebook_rows.append(row)

    failures = []
    for guid, entry in note_states.items():
        if entry.get("status") in ("failed", "skipped") and entry.get("error"):
            failures.append(
                {
                    "title": entry.get("title") or guid,
                    "notebook": entry.get("notebook", ""),
                    "status": entry["status"],
                    "reason": entry["error"],
                    "attempts": entry.get("attempts", 0),
                }
            )

    totals = buckets(all_guids)
    done = totals["done"]
    elapsed = _elapsed_seconds(state)
    eta = None
    if done > 0 and totals["pending"] > 0:
        eta = round(elapsed / done * totals["pending"])

    return {
        "generated_at": utcnow(),
        "run_id": state.get("run_id"),
        "source": state.get("source"),
        "status": "pilot" if state.get("pilot") else "running",
        "elapsed_seconds": round(elapsed),
        "eta_seconds": eta,
        "totals": {
            **totals,
            "fetched": state.get("counters", {}).get("fetched", 0),
            "notes": len(all_guids),
            "notebooks": len(notebooks),
            "stacks": len(stacks),
            "tags": manifest.get("totals", {}).get("tags", len(manifest.get("tags", []))),
            "attachments": manifest.get("totals", {}).get("attachments", 0),
        },
        "stacks": stack_rows,
        "notebooks": notebook_rows,
        "failures": failures,
    }
