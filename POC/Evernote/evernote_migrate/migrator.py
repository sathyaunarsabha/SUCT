from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from . import converter, dashboard, progress
from .config import Config
from .state import JsonStore, merge_manifest_notes, new_state, utcnow
from .vault import VaultWriter


class Migrator:
    def __init__(self, config: Config, source: Any, dry_run: bool = False) -> None:
        self.config = config
        self.source = source
        self.dry_run = dry_run
        self.vault = VaultWriter(config, dry_run=dry_run)
        self.manifest_store = JsonStore(config.path("manifestPath"))
        self.state_store = JsonStore(config.path("statePath"))
        self.progress_store = JsonStore(config.path("progressPath"))
        if hasattr(source, "set_checkpoint_callback"):
            source.set_checkpoint_callback(self._checkpoint)

    def _checkpoint(self) -> None:
        """Called from inside retry backoff so a power-off loses no work."""
        state = self.state_store.load()
        manifest = self.manifest_store.load()
        if state:
            self.state_store.save(state)
            if manifest:
                self._write_progress(manifest, state)

    # ---------- manifest ----------

    def manifest(self, refresh: bool = False) -> dict[str, Any]:
        cached = self.manifest_store.load()
        if cached and not refresh:
            return cached
        manifest = self.source.discover()
        self._validate_manifest(manifest)
        self.manifest_store.save(manifest)
        return manifest

    @staticmethod
    def _validate_manifest(manifest: dict[str, Any]) -> None:
        if not manifest.get("notes"):
            raise RuntimeError("Discovery returned no notes; refusing to continue.")
        if not manifest.get("notebooks"):
            raise RuntimeError("Discovery returned no notebooks; refusing to continue.")

    @staticmethod
    def signature(manifest: dict[str, Any]) -> str:
        payload = {
            "source": manifest.get("source"),
            "notes": sorted(manifest.get("notes", {})),
        }
        return hashlib.sha256(
            json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
        ).hexdigest()[:16]

    # ---------- state / progress ----------

    def _load_state(self, manifest: dict[str, Any], pilot: bool = False) -> dict[str, Any]:
        signature = self.signature(manifest)
        state = self.state_store.load()
        if not state or state.get("manifest_signature") != signature or state.get("source") != self.source.name:
            state = new_state(self.source.name, signature)
        state["pilot"] = pilot
        merge_manifest_notes(state, manifest)
        return state

    def _write_progress(self, manifest: dict[str, Any], state: dict[str, Any]) -> dict[str, Any]:
        data = progress.derive(manifest, state)
        self.progress_store.save(data)
        dashboard.write(self.config.path("dashboardPath"), data)
        return data

    def status(self) -> dict[str, Any]:
        manifest = self.manifest_store.load() or self.manifest()
        state = self.state_store.load() or new_state(self.source.name, self.signature(manifest))
        return self._write_progress(manifest, state)

    # ---------- migration ----------

    def _cache(self, guid: str) -> JsonStore:
        return JsonStore(self.config.path("workspacePath") / "cache" / f"{guid}.json")

    @staticmethod
    def _collect_tags(note: dict[str, Any], registry: dict[str, Any], manifest: dict[str, Any]) -> None:
        known = {str(tag.get("id")): tag for tag in manifest.get("tags", [])}
        for tag in note.get("tags", []):
            identity = str(tag.get("id") or "")
            if not identity:
                continue
            parent = tag.get("parentId")
            if parent is None:
                parent = known.get(identity, {}).get("parentId") or known.get(identity, {}).get("parentGuid")
            registry[identity] = {
                "id": identity,
                "name": tag.get("name") or known.get(identity, {}).get("name") or identity,
                "parentId": parent,
            }

    def _fetch_and_cache(
        self,
        guid: str,
        entry: dict[str, Any],
        state: dict[str, Any],
        registry: dict[str, Any],
        manifest: dict[str, Any],
    ) -> bool:
        try:
            note = self.source.get_note(guid)
            self._cache(guid).save(note)
            self._collect_tags(note, registry, manifest)
            notebook_id = str(note.get("notebookId") or "")
            notebook_info = manifest.get("notebooksById", {}).get(notebook_id)
            if notebook_info:
                entry["notebook"] = notebook_info.get("name", "")
                entry["stack"] = notebook_info.get("stack", "")
            entry["title"] = note.get("title") or entry.get("title")
            entry["fetched"] = True
            entry["error"] = None
            state["counters"]["fetched"] = state["counters"].get("fetched", 0) + 1
            return True
        except Exception as exc:
            entry["status"] = "failed"
            entry["error"] = f"fetch: {type(exc).__name__}: {exc}"
            entry["attempts"] = int(entry.get("attempts", 0)) + 1
            state["counters"]["failed"] += 1
            print(f"[FAIL fetch] {entry.get('title') or guid}: {entry['error']}")
            return False

    @staticmethod
    def _select_notes(
        manifest: dict[str, Any],
        state: dict[str, Any],
        pilot: bool = False,
        limit: int | None = None,
    ) -> list[tuple[str, dict[str, Any]]]:
        ordered = sorted(
            manifest["notes"].items(),
            key=lambda item: (
                item[1].get("stack") or "",
                item[1].get("notebook") or "",
                item[1].get("title") or item[0],
            ),
        )
        eligible: list[tuple[str, dict[str, Any]]] = []
        for guid, note_meta in ordered:
            entry = state["notes"][guid]
            if entry.get("status") == "done":
                continue
            if entry.get("status") == "skipped" and not pilot:
                continue
            eligible.append((guid, note_meta))

        if not pilot or limit == 0:
            return eligible[:limit] if limit is not None else eligible

        # A pilot should cover many stacks, not just the first alphabetical bucket.
        groups: dict[tuple[str, str], list[tuple[str, dict[str, Any]]]] = {}
        for item in eligible:
            key = (item[1].get("stack") or "", item[1].get("notebook") or "")
            groups.setdefault(key, []).append(item)
        order = sorted(groups, key=lambda key: (-len(groups[key]), key))
        selected: list[tuple[str, dict[str, Any]]] = []
        for index in range(max((len(items) for items in groups.values()), default=0)):
            for key in order:
                if index < len(groups[key]):
                    selected.append(groups[key][index])
                    if len(selected) >= limit:
                        return selected
        return selected

    def _pilot_add_tag_sample(
        self,
        selected: list[tuple[str, dict[str, Any]]],
        state: dict[str, Any],
        registry: dict[str, Any],
        manifest: dict[str, Any],
    ) -> list[tuple[str, dict[str, Any]]]:
        """Ensure the pilot exercises a real nested tag, with its attachment if present."""
        if any(tag.get("parentId") for tag in registry.values()):
            return selected
        selected_ids = {guid for guid, _ in selected}
        candidates = [
            (guid, meta)
            for guid, meta in sorted(
                manifest["notes"].items(), key=lambda item: item[1].get("title") or item[0]
            )
            if guid not in selected_ids
        ]
        for guid, meta in candidates[:150]:
            entry = state["notes"][guid]
            if not self._fetch_and_cache(guid, entry, state, registry, manifest):
                continue
            cached = self._cache(guid).load() or {}
            if any(tag.get("parentId") for tag in cached.get("tags", [])):
                print(f"[pilot] added nested-tag sample: {entry.get('title') or guid}")
                if selected:
                    selected[-1] = (guid, meta)
                else:
                    selected.append((guid, meta))
                break
        return selected

    def run(self, pilot: bool = False, limit: int | None = None, refresh: bool = False) -> dict[str, Any]:
        manifest = self.manifest(refresh=refresh)
        state = self._load_state(manifest, pilot=pilot)
        registry: dict[str, Any] = state.setdefault("tag_registry", {})
        for tag in manifest.get("tags", []):
            identity = str(tag.get("id") or tag.get("guid") or tag.get("name") or "")
            if identity and identity not in registry:
                registry[identity] = {
                    "id": identity,
                    "name": tag.get("name"),
                    "parentId": tag.get("parentId") or tag.get("parentGuid"),
                }

        checkpoint_every = max(1, int(self.config.get("checkpointEvery", 1)))
        selected = self._select_notes(manifest, state, pilot=pilot, limit=limit)

        # Phase 1: fetch and cache every selected note, collecting tag parent links.
        for index, (guid, _meta) in enumerate(selected, 1):
            entry = state["notes"][guid]
            if not entry.get("fetched"):
                self._fetch_and_cache(guid, entry, state, registry, manifest)
            state["last_note_guid"] = guid
            state["updated_at"] = utcnow()
            if index % checkpoint_every == 0:
                self.state_store.save(state)
                self._write_progress(manifest, state)

        if pilot:
            selected = self._pilot_add_tag_sample(selected, state, registry, manifest)

        # Tag parents are now known; resolve full nested paths before writing.
        tag_paths = converter.build_tag_paths(
            registry.values(),
            str(self.config.get("tagSeparator", "/")),
            str(self.config.get("tagSpaceReplacement", "-")),
        )
        note_link_map: dict[str, str] = {}
        for guid, entry in state["notes"].items():
            target = self.vault.note_path(
                entry.get("stack"), entry.get("notebook"), entry.get("title") or guid
            ).with_suffix("")
            note_link_map[guid] = target.as_posix()

        # Phase 2: convert cached notes and write them into the vault.
        used_paths = {
            entry.get("path")
            for entry in state["notes"].values()
            if entry.get("status") == "done" and entry.get("path")
        }
        for index, (guid, _meta) in enumerate(selected, 1):
            entry = state["notes"][guid]
            if entry.get("status") == "done" or not entry.get("fetched"):
                continue
            try:
                note = self._cache(guid).load()
                if not isinstance(note, dict):
                    raise RuntimeError("cached note is empty")
                self._process_note(guid, entry, state, note, tag_paths, note_link_map, used_paths)
                entry["status"] = "done"
                entry["error"] = None
                state["counters"]["done"] += 1
            except Exception as exc:
                entry["status"] = "failed"
                entry["error"] = f"convert: {type(exc).__name__}: {exc}"
                entry["attempts"] = int(entry.get("attempts", 0)) + 1
                state["counters"]["failed"] += 1
                print(f"[FAIL write] {entry.get('title') or guid}: {entry['error']}")
            state["last_note_guid"] = guid
            state["updated_at"] = utcnow()
            if index % checkpoint_every == 0:
                self.state_store.save(state)
                self._write_progress(manifest, state)

        self.state_store.save(state)
        self._write_progress(manifest, state)
        return state

    def _process_note(
        self,
        guid: str,
        entry: dict[str, Any],
        state: dict[str, Any],
        note: dict[str, Any],
        tag_paths: dict[str, str],
        note_link_map: dict[str, str],
        used_paths: set[str],
    ) -> None:
        resource_map: dict[str, str] = {}
        for attachment in note.get("attachments", []):
            key = str(attachment.get("hash") or attachment.get("id") or "")
            filename = state["resources"].get(key)
            if not filename:
                filename = attachment.get("filename") or f"{key[:32]}.bin"
                basename = Path(filename).name
                if any(existing == basename for other, existing in state["resources"].items() if other != key):
                    filename = f"{key[:8]}_{basename}"
                data = self.source.get_attachment(guid, key)
                info = self.vault.write_resource(filename, data)
                filename = Path(info["path"]).name
                state["resources"][key] = filename
                state["counters"]["resources"] += 1
            resource_map[key] = filename

        tags = []
        for tag_ref in note.get("tags", []):
            identity = str(tag_ref.get("id") or "")
            path = tag_paths.get(identity)
            if path:
                tags.append(path)
            elif tag_ref.get("name"):
                tags.append(converter.normalize_tag(tag_ref["name"], self.config.get("tagSpaceReplacement", "-")))

        body, warnings = converter.html_to_markdown(
            note.get("content"),
            resource_map,
            note_link_map,
            str(self.config.get("resourcesDir", "_resources")),
        )
        task_lines = [
            f"- [{'x' if str(task.get('status', '')).lower() in ('done', 'completed', 'true') else ' '}] {task.get('title', '')}"
            for task in note.get("tasks", [])
            if task.get("title") and task.get("title") not in body
        ]
        if task_lines:
            body += "\n## Tasks\n\n" + "\n".join(task_lines) + "\n"

        metadata = {
            "title": note.get("title") or entry.get("title") or guid,
            "created": note.get("created"),
            "updated": note.get("updated"),
            "source": note.get("source"),
            "notebook": entry.get("notebook"),
            "stack": entry.get("stack"),
            "evernote_guid": guid,
        }
        content = converter.frontmatter(metadata, tags) + body
        if warnings:
            content += "\n> [!warning] " + "; ".join(warnings) + "\n"
        if self.config.get("embedTagsInNote", True) and tags:
            content += "\n" + " ".join(f"#{tag}" for tag in tags) + "\n"

        relative = self.vault.note_path(entry.get("stack"), entry.get("notebook"), metadata["title"])
        candidate = relative
        suffix = 2
        while candidate.with_suffix("").as_posix() in used_paths:
            candidate = relative.with_name(relative.stem + f"-{suffix}" + relative.suffix)
            suffix += 1
        info = self.vault.write_note(candidate, content)
        used_paths.add(candidate.with_suffix("").as_posix())
        entry["path"] = info["path"]
        entry["size"] = info["size"]
        entry["title"] = metadata["title"]

    # ---------- verification ----------

    def verify(self) -> dict[str, Any]:
        manifest = self.manifest_store.load() or self.manifest()
        state = self.state_store.load() or {}
        missing = []
        for guid, entry in state.get("notes", {}).items():
            if entry.get("status") != "done" or not entry.get("path"):
                continue
            path = self.config.path("vaultPath") / entry["path"]
            if not path.exists():
                missing.append({"title": entry.get("title", guid), "path": entry["path"]})
        broken_links: list[dict[str, str]] = []
        link_pattern = re.compile(r"\[\[([^\]|]+)(?:\|[^\]]*)?\]\]")
        for guid, entry in state.get("notes", {}).items():
            if entry.get("status") != "done" or not entry.get("path"):
                continue
            path = self.config.path("vaultPath") / entry["path"]
            if not path.exists():
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            for match in link_pattern.finditer(text):
                target = match.group(1).strip()
                if not target:
                    continue
                # Resource embeds and file links may include an extension; note links do not.
                has_ext = bool(re.search(r"\.[A-Za-z0-9]{1,10}$", target))
                candidates = [self.config.path("vaultPath") / target]
                if not has_ext:
                    candidates.append(self.config.path("vaultPath") / (target + ".md"))
                if not any(candidate.exists() for candidate in candidates):
                    broken_links.append({"note": entry.get("title", guid), "target": target})
        result = {
            "notes_in_manifest": len(manifest.get("notes", {})),
            "notes_done": sum(1 for e in state.get("notes", {}).values() if e.get("status") == "done"),
            "missing_files": missing,
            "broken_links": broken_links,
        }
        self.progress_store.save({"verify": result, "generated_at": utcnow()})
        return result
