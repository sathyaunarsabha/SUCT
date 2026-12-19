# Audio Processing Requirements

## Scope

This document captures requirements for the audio-processing workspace at `C:\Rakesh\SUS_Github\SUCT\AudioProcessing`.

It is intentionally separate from the Zoom recording downloader POC in `POC/Zoom`. The Zoom downloader and the audio processor should share only stable interfaces (for example, downloaded audio files on disk), not implementation.

**Primary language of recordings:** mostly Tamil (mixed content may exist).

## Decisions (current session)

- Zoom recording downloader direction: **Option D** (small local app/UI with resumable download engine).
- Audio-processing workspace: **this folder** (`AudioProcessing`) is the home for requirements, scripts, manifests, and future app code.
- Transcription POC direction: evaluate **T1 + T2 first**.
  - **T1:** local `faster-whisper` baseline (`large-v3` quality target; `large-v3-turbo` for speed comparison).
  - **T2:** Tamil-focused local ASR model(s) (e.g. Indic/AI4Bharat Tamil ASR) compared against T1 on representative files.
- Build now: **first audio-processor POC script** that discovers audio files from a root folder.
- Build later (separate session): everything beyond discovery/POC, using this requirements file as the source of truth.

## Current POC (implemented now)

### Goal

Provide a safe, read-only discovery script that scans a root folder and produces a manifest of audio files to be processed.

### POC behavior

- Input: `--root <folder>` (required), optional `--output <json>` (default: `manifests/audio_manifest.json`).
- Recursively scans the root folder.
- Includes common audio/video containers that may contain speech audio: `.mp3`, `.wav`, `.m4a`, `.aac`, `.flac`, `.ogg`, `.opus`, `.wma`, `.mp4`, `.mkv`, `.webm`, `.mov`.
- Captures per-file metadata: path, relative path, extension, size bytes, modified time, and a stable file ID (SHA-256 of normalized relative path).
- Writes a JSON manifest with scan summary counts and file records.
- Read-only: does **not** modify, move, rename, or transcribe audio.
- Handles Windows paths and missing/inaccessible files gracefully.

### POC command

```powershell
python .\scripts\discover_audio_files.py --root "D:\Recordings" --output .\manifests\audio_manifest.json
```

## Future requirements (to implement in later sessions)

### 1. Audio enhancement / voice

- Audio voice model and voice regeneration.
- Enhance all meditations and speeches.
- Preserve original files; write enhanced outputs as derived artifacts with clear provenance.

### 2. Audio classification

- Detect duplicates.
- Classify content type: speech / meditation / song / other.
- Identify speaker/source where possible: Ayya, Doctor Ayya, Sarada Madam, Chandran Sir, others/unknown.
- Identify meditation type.
- Assess audio quality (noise level, clipping, silence ratio, intelligibility, sample rate/channels).
- Store confidence scores and manual-review flags.

### 3. Noise cleanup

- Automatic basic noise leveling/normalization.
- AI noise reduction.
- Keep original + cleaned versions; record processing parameters.

### 4. Audio-to-text transcription

- Separate processing pipeline from download.
- T1/T2 evaluation first on representative Tamil recordings.
- Select best model by Tamil readability/accuracy on real samples (WER/sample review).
- Output formats: `.txt`, `.srt`/`.vtt`, and structured `.json` (segments, timestamps, confidence where available).
- Track progress per file and overall ETA (duration/chunks processed).
- Resume-safe state: `pending / transcribing / done / failed / skipped`.
- Handle long files via chunking; retain timestamps.

### 5. Obsidian notebook from transcriptions

- Generate Obsidian-ready Markdown notes from transcripts.
- Content-based tagging.
- Content-based audio categorization.
- Retrieve impactful quotes.
- Retrieve repeating quotes/themes across files.
- Link notes to source audio, timestamps, and processing metadata.

### 6. File/status tracking

Maintain processing status (currently tracked in Google Sheets; migrate to local manifest/DB with optional sync/export):

- Meditation already fetched to Mounam set.
- Speech fetched to speech telecast.
- Added to content category.
- Download/transcription/enhancement/classification states.
- Verification and deletion workflow states (for Zoom source recordings).

### 7. Downstream content products

- Course creation using transcriptions.
- Book creation using transcriptions.
- Chatbot using transcriptions (RAG/index over transcript corpus).

## Zoom downloader requirements (Option D, separate app)

These are captured here for context; implementation belongs in the Zoom/downloader workstream.

- Automatically download recordings from Zoom account to an external hard disk location.
- Resumable downloads across PC shutdown/restart (no download while PC is off).
- Persistent manifest/state: pending / downloading / completed / verified / deleted-remote / failed.
- Refresh Zoom auth/download URLs on resume.
- Verify before delete (size/checksum; optional manual playback confirmation).
- Delete from Zoom only after verified state; prefer trash first, then permanent delete.
- Show per-file and overall progress, speed, and ETA for remaining downloads.
- Small local UI/dashboard.

## Non-functional requirements

- **Safety:** never delete or overwrite originals automatically; destructive actions require explicit verified state and user action.
- **Resumability:** all long-running jobs must be restart-safe after shutdown/crash.
- **Observability:** progress, ETA, logs, and error reasons.
- **Portability:** run on Windows with installed Python; paths must support external HDD locations.
- **Privacy/cost control:** prefer local processing first (T1/T2) before cloud STT.
- **Auditability:** manifests record inputs, outputs, model/version, timestamps, and status.

## Suggested next session

1. Run discovery POC on the real external-HDD root and review manifest.
2. Add a transcription manifest/worker skeleton (`pending -> transcribing -> done`).
3. Benchmark T1 (`faster-whisper`) vs T2 (Tamil-focused model) on 2–3 representative files.
4. Pick default model/settings and add batch transcription with progress + resume.
