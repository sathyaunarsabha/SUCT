# Audio/Video Catalog Requirements (Option B)

## Purpose

Define requirements for a local, portable catalog system that tracks audio/video files on an external hard disk, their processing/tagging status, and related workflows (scan/review, duplicates, Obsidian sync, reporting).

This is the source-of-truth plan for the catalog/dashboard workstream. It complements `AUDIO_PROCESSING_REQUIREMENTS.md` (transcription/enhancement pipeline).

## Decisions (confirmed)

- **Chosen option:** **Option B** — local catalog DB (SQLite) + local web dashboard + Obsidian sync.
- **Catalog location:** this folder (`AudioProcessing/`), e.g. `AudioProcessing/catalog/` (portable project data; not stored on the HDD).
- **Primary editor:** user (Rakesh). Ganesh is not a direct catalog editor.
- **Obsidian vault location:** configurable (user can point to the vault path). Vault may be on local disk or HDD.
- **HDD root path:** configurable. Catalog is linked to a specific hard disk using a disk signature file.
- **Scale:** ~4 TB total data (thousands of files; mixed audio/video formats).
- **UI:** local web app (runs in browser on Windows).

## Goals

- Maintain a reliable catalog of all audio/video files under a configured HDD root.
- Track multi-dimensional processing status (manual + automated updates).
- Provide a dashboard for search/filter/edit, review workflows, and reports.
- Detect disk changes (new/moved/deleted/changed files) by scan and show a **review/approval diff** before applying.
- Support “is this file/folder already in my database?” lookup.
- Sync/append tagging information to Obsidian notes (vault path configurable).
- Detect duplicates better than filename/size alone using **raw-audio comparison** and **transcription comparison**.
- Compare any two audio/video files to show **what audio edits/changes were made** between them (see “Audio edit diff / version comparison” below).
- Import/migrate existing Google Sheet status data.

## Non-goals (for initial phases)

- No automatic deletion/overwrite/move of original media files.
- No multi-user concurrent editing. (Single primary editor.)
- No cloud dependency required for core catalog/dashboard.
- No automatic “apply all” disk changes without review (except explicitly configured safe auto-rules).

## Storage & identity

### Catalog storage (in this folder)

Proposed layout:

```text
AudioProcessing/
  catalog/
    catalog.db                # SQLite source of truth (local)
    config.yaml               # disk/vault/status taxonomy/pipeline config
    imports/                  # Google Sheet CSV exports, mapping files
    reports/                  # generated CSV/JSON/Markdown reports
    scans/                    # scan snapshots / diff reports
    logs/                     # app/job logs
  manifests/                  # discovery/transcription manifests (existing)
  scripts/
```

Notes:
- `catalog.db` may grow (fingerprints/transcript refs). Keep it portable and back it up.
- Add `.gitignore` rules for `catalog/catalog.db`, `catalog/logs/`, large scan snapshots, and any generated caches as needed. Keep `config.yaml` and schema/docs versioned.

### Hard disk linkage (signature)

To identify the correct HDD when plugged in (drive letter may change), use a signature file on the HDD root (similar to FreeFileSync):

- Signature file (example): `<HDD_ROOT>/.audio_catalog_disk_id.json`
- Contents (example):
  - `disk_id` (UUID, stable)
  - `label` (e.g., "Rakesh-Audio-HDD")
  - `created_at`
  - `notes` (optional)
- Catalog `config.yaml` stores:
  - `disk_id` (expected)
  - `disk_label`
  - `last_known_root` (e.g., `E:\`)
  - `signature_file_name`
- On startup/scan, app resolves the HDD by:
  1. try `last_known_root`
  2. if missing/mismatched, scan available drives for the signature file with matching `disk_id`
  3. if not found, ask user to locate HDD root and optionally write/confirm signature
- Catalog records store file paths **relative to HDD root** (plus optional absolute last-seen path). Identity must not depend on drive letter.

### File identity (stable across moves/renames)

Each cataloged file gets a stable internal `file_uid` (UUID). Identity and matching use layered evidence:

- **Primary content identity:** strong content hash (e.g., SHA-256) computed in a background job (may be deferred for 4 TB; resumable).
- **Fast pre-check:** size + partial hash (head/middle/tail) for quick move/duplicate candidate detection.
- **Audio fingerprint:** perceptual fingerprint for raw-audio duplicate/similarity detection (audio content; tolerant of container/bitrate changes where feasible).
- **Path identity:** current `relative_path` (mutable). Keep path history.
- **Discovery ID:** current script uses SHA-256 of normalized relative path; this is useful for a scan snapshot but **not** a stable identity across moves. It may be stored as `path_hash_v1` for compatibility.

Move/rename handling rule:
- If a file disappears from path A and appears at path B with matching content identity (hash/strong partial-hash+size), record as **move/rename** (same `file_uid`) and require review/confirmation when confidence is not 100%.

## Data model (conceptual)

### Core entities

- **disk**: disk_id, label, signature, last_seen_root.
- **file**: file_uid, current_relative_path, file_name, extension, size_bytes, mtime, media_type (audio/video/unknown), duration/codec (optional), exists_on_disk, first_seen_at, last_seen_at, content_hash, partial_hash, audio_fingerprint_id, notes.
- **file_path_history**: file_uid, old_relative_path, new_relative_path, change_type (move/rename/add/delete), detected_at, approved_at, approved_by.
- **status_value**: file_uid, status_dimension, value, method (optional), confidence (optional), source (manual/scan/import/auto), updated_at, updated_by/job.
- **status_history**: append-only audit of status changes.
- **tag**: tag_id, name, parent_tag_id/path (hierarchy).
- **file_tag**: file_uid, tag_id, source (manual/auto/import), confidence, evidence (timestamp/quote/transcript ref).
- **transcript**: file_uid, model, language, version, path, segments_json_path, created_at.
- **duplicate_candidate**: left_file_uid, right_file_uid, score, match_type (exact-hash/audio-fingerprint/transcript-similarity/manual), evidence, review_status.
- **job/run**: scan/fingerprint/transcribe/duplicate/obsidian-sync job state, progress, errors.

### Configurable status taxonomy

Statuses are **multi-dimensional** (a file can have values in multiple dimensions at once). Dimensions, allowed values, colors, and methods are configurable in `config.yaml` (UI can edit; config is versioned/backed up).

#### Initial dimensions/values (from current workflow)

**1. tagging_status** (single-select)
- `DVF` — file is in DVF format; needs conversion; audio quality may be low and may need voice regeneration.
- `Video` — video file.
- `Unknown format` — unknown format; could not process yet.
- `Noise` — has lot of noise.
- `To Allocate` — not tagged and not allocated to tagging team.
- `Allocated` — allocated to tagging team; tagging not generated.
- `To Tag` — tagging generated but not added to Obsidian database.
- `Complete` — tagging present in Obsidian.
- `Not Required` (optional, configurable) — explicitly excluded from tagging.

**2. other_status** (multi-select flags)
- `Duplicate` — identified as duplicate (should link to duplicate candidate/keeper record).
- `ReleasedToPublic`
- `ShortClipDone` — used to create short clips and telecasted in Zoom meeting.
- `Categorized` — added to categories maintained in a separate folder on HDD.

**3. backup_status** (single-select)
- `Pending`
- `Auto Done`
- `Manual Done`

**4. ganesh_sync_status** (single-select / workflow flag)
- `Not Applicable`
- `To Sync` — new file added by me; needs sync to Ganesh.
- `Received From Ganesh` — new file came from Ganesh (set by scan/import review).
- `Synced` (optional)

**5. noise_improvement_status** (single-select)
- `Not Assessed`
- `Not Needed`
- `Needs Improvement`
- `Improved`
- `Failed`

**6. noise_improvement_method** (single-select or free+suggested; configurable list)
- `None`
- `Manual - Audacity`
- `Manual - Other`
- `AI - RNNoise` (example)
- `AI - VoiceFixer` (example)
- `AI - Other` (configurable)
- User can add methods in config/UI.

**7. pipeline/automation statuses** (system-managed, optional but recommended)
- `transcription_status`: `Pending / Queued / Running / Done / Failed / Skipped`
- `fingerprint_status`: `Pending / Done / Failed / Skipped`
- `obsidian_sync_status`: `Pending / Synced / Failed / Skipped`

Notes:
- The UI must allow adding new dimensions/values/methods without code changes.
- Status updates must record source and timestamp (manual vs auto/import).

## Workflows

### 1. Initial import

- Configure HDD root / disk signature.
- Scan HDD root and create catalog records (discovery).
- Import Google Sheet CSV (see “Google Sheet import”).
- Reconcile imported rows to scanned files using mapping rules; unmatched rows go to a review queue.

### 2. Scan + review/apply (core workflow)

Trigger: manual “Scan disk” from dashboard.

Scan produces a diff/report:
- **New on disk, not in catalog** (common: files received from Ganesh) -> action: *Add to catalog*.
- **In catalog, missing on disk** (deleted/moved outside known path) -> action: *Mark missing / confirm deleted / match to moved file*.
- **Moved/renamed candidate** (missing + new with matching hash/fingerprint/size) -> action: *Approve move* (update relative_path, keep history & statuses).
- **Changed file** (same path, size/hash changed) -> action: *Review* (re-hash/re-fingerprint/re-transcribe?).
- **Duplicate candidate** -> action: *Review/merge/link* (never auto-delete).

Rules (per user):
- New files from Rakesh synced to Ganesh: no catalog update needed.
- New files from Ganesh found on HDD: add to catalog after scan discovery (via review/apply).
- Delete/move on HDD: catalog may need manual management; scan must highlight discrepancies. No silent destructive catalog cleanup.

### 3. Manual status/tag management

- Dashboard grid supports filtering, bulk select, and manual status edits.
- Edits write audit history (`status_history`).
- Configurable status dimensions/values/methods editable in settings UI.

### 4. Google Sheet import

Preferred input: **CSV export** from Google Sheet (user exports; app imports). Also accept XLSX if easy, but CSV is the baseline.

Import requirements:
- Preserve original row data in an import audit table/file.
- Support column mapping (sheet columns may not match folder structure).
- Support conventions used in sheet (user will provide details during import work).
- Matching strategies (configurable): exact relative path, normalized path, filename+folder, filename+size/duration, manual mapping.
- Unmatched rows/ambiguous matches go to “Import review” queue; user resolves.
- Import can update statuses/tags without changing file identity.

### 5. Obsidian sync

- Configurable vault path and note location strategy.
- Default: mirror HDD folder structure inside a vault subfolder (configurable) or create notes in a designated catalog folder.
- One note per media file, with stable frontmatter key (`file_uid`, relative path, hashes/ids as available).
- Sync mode:
  - **Append/update managed sections** (tags/status/links) without destroying user-written notes.
  - Write tags in frontmatter and/or body (`#tag/subtag`) per configurable convention.
- Tag hierarchy maintained (parent/child tags) and mapped to Obsidian tags.
- Link note to source file path and (when available) transcript/timestamps.
- Scan/sync report shows created/updated/skipped/conflicted notes.

### 6. Duplicate detection (feature)

Goal: better duplicate detection than DupeGuru/name matching.

Methods (layered):
- **Exact duplicate:** same content hash (and/or same size + strong hash).
- **Raw-audio duplicate/similarity:** perceptual audio fingerprint / similarity score (tolerates re-encode/container differences where possible).
- **Transcription comparison:** compare normalized transcript text/segments (e.g., text similarity / MinHash / embedding similarity) for speech/meditation content; useful when audio fingerprints are unavailable or files are different recordings of same content.

Behavior:
- Produce duplicate-candidate groups with score, method, evidence, and recommended keeper.
- Never auto-delete. User reviews and marks: `Duplicate`, keep, ignore, or merge metadata.
- Works within catalog and also for “check input folder” queries.

### 7. “Check input folder against DB”

User can select an input folder (inside or outside HDD root). App scans it and reports:
- exact matches already in catalog (by hash)
- probable matches (audio fingerprint / transcript similarity / name+size)
- new files not present in catalog
- optional action: import/copy records into catalog review queue

### 8. Audio edit diff / version comparison (feature)

Goal: given two versions of a recording (e.g., original vs noise-reduced / normalized / regenerated / re-encoded / trimmed), show **what changed** so edits are transparent and reviewable.

Inputs:
- Any two cataloged files, or a catalog file vs an external file path (read-only comparison).
- Common real use case: original on `D:\Ganesh anna` + derived/processed version created elsewhere (originals are never overwritten).

Comparison outputs (as available from audio analysis):
- **File/container metadata diff:** duration, sample rate, channels, codec/bitrate, size, loudness (LUFS/RMS/peak), dynamic range, silence ratio.
- **Aligned waveform/spectrogram visual diff:** time-aligned waveforms and spectrograms with highlighted changed regions.
- **Edit/change detection report:** time ranges where audio differs, with classification where feasible:
  - added/removed or trimmed silence
  - loudness/normalization gain changes
  - noise reduction (noise floor/spectral changes)
  - clipping/limiting or compression changes
  - inserted/deleted/reordered or replaced speech segments
  - fade-in/fade-out, speed change, re-encode/quality change
- **Transcript diff (when transcripts exist):** text/segment diff to identify spoken-content edits (e.g., changed mantra/phrase, omitted/added content), with timestamps.
- **Processing provenance:** if one file is a derived version of another, show recorded processing details (method, parameters, model/tool/version, timestamp, noise-improvement status/method) and link to the `jobs`/artifact lineage.
- **Summary verdict:** e.g. “noise reduction only”, “loudness normalization + 12s trim at start”, “content changed at 03:14 — review”, “same audio, different container”.

Behavior:
- **Read-only:** never modifies/deletes either file; no automatic merge/overwrite.
- Results saved as a comparison report (JSON + Markdown/HTML, optionally with waveform images) linked to both file records.
- Confidence scores and “needs manual listen” flags for ambiguous differences.
- Must work for both exact same-length processed versions and different-length/trimmed versions (via time alignment / DTW-style alignment where feasible).
- Expose from: File detail (“Compare with another file”), Catalog multi-select (“Compare two files”), and a dedicated **Audio Diff** tab.

### 9. Automation hooks (future phases)

- Trigger transcription/tagging/fingerprint jobs for selected files or missing-status files.
- Job progress, resumability, logs, and per-file errors.
- Auto-update statuses on job completion/failure (with source=`auto`).

## Dashboard / reports (local web app)

Minimum views:

- **Overview:** totals, by status dimension, by folder, recent scan/import/jobs.
- **Catalog grid:** searchable/filterable table (path, type, size, duration, tags, all status dimensions, exists/missing, last seen).
- **File detail:** metadata, status history, tags, transcript links, duplicates, path history, actions.
- **Scan review:** diff queue (new/missing/moved/changed/duplicates) with approve/apply actions.
- **Import review:** unmatched/ambiguous Google Sheet rows and folder-check results.
- **Duplicates review:** candidate groups, scores, evidence, keep/ignore/mark actions.
- **Audio Diff tab:** compare two audio files, show metadata/waveform/spectrogram/transcript diffs and detected edit summary; save comparison reports.
- **Reports:** export CSV/JSON/Markdown (e.g., To Allocate, To Tag, missing-on-disk, duplicates, backup pending, needs noise improvement, received from Ganesh).
- **Settings:** HDD root/signature, Obsidian vault path, status taxonomy/methods, scan/automation settings.

## Non-functional requirements

- **Safety:** never modify/delete original media files automatically. Destructive actions require explicit user action.
- **Auditability:** status/path changes recorded with timestamp and source (manual/import/auto/scan-apply).
- **Resumability:** scans/hashing/fingerprinting/transcription jobs are restart-safe and incremental.
- **Performance:** handle 4 TB catalog via incremental scans, background hashing/fingerprinting, and paging in UI.
- **Portability:** Windows-first; paths handle external HDD drive-letter changes via disk signature + relative paths.
- **Offline/local-first:** core catalog/dashboard works without internet.
- **Backup:** simple backup/export of `catalog.db` + config + reports.

## Suggested implementation phases

1. **Phase 1 — Foundation**
   - Config (`config.yaml`) for disk signature, HDD root, Obsidian vault path, status taxonomy.
   - SQLite schema + migrations.
   - Extend discovery scan to write into catalog (or import manifest).
   - Google Sheet CSV import with mapping/review queue.
2. **Phase 2 — Dashboard & scan review**
   - Local web app (catalog grid, file detail, manual status edits, reports).
   - Rescan diff + approve/apply workflow (new/missing/moved/changed).
   - “Check input folder against DB”.
3. **Phase 3 — Obsidian sync**
   - Generate/update notes with managed frontmatter/tag sections.
   - Tag hierarchy mapping and sync reports.
4. **Phase 4 — Automation**
   - Background jobs for hashing, transcription, auto-tagging.
   - Auto status updates and job dashboard.
5. **Phase 5 — Duplicate intelligence + audio edit diff**
   - Audio fingerprinting + similarity search.
   - Transcript-similarity duplicate detection.
   - Duplicate review UI and evidence.
   - Audio edit diff / version comparison (metadata, waveform/spectrogram, transcript diff, edit classification, provenance, comparison reports).

## Open inputs needed later (when starting implementation/import)

- Google Sheet CSV export(s) and column meanings/conventions.
- Obsidian vault path and preferred note/tag structure.
- Preferred “source of truth” for tags when catalog and Obsidian differ (recommended: catalog is source of truth; Obsidian is synced view).
- Whether Ganesh ever needs read-only access to reports (CSV export) vs no shared catalog access.
