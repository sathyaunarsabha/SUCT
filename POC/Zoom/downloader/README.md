# Zoom Recording Downloader (Option D)

Small local app/UI for downloading Zoom cloud recordings to a local/external drive.

## Defaults
- Reuses Zoom S2S OAuth credentials from `../backend/.env` (or `backend/.env`).
- Downloads all cloud recording file types.
- One download at a time.
- Resumable downloads (`.part` + HTTP Range).
- Manifest/state stored on the download drive: `<download_root>/.zoom_downloader/manifest.sqlite`.
- Verify-before-delete: remote delete is allowed only for verified items and moves recordings to Zoom trash by default.

## Setup
```powershell
cd C:\Rakesh\SUS_Github\SUCT\POC\Zoom\downloader
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

## Run
```powershell
cd C:\Rakesh\SUS_Github\SUCT\POC\Zoom\downloader
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8010 --app-dir backend
```

Open http://localhost:8010

## Notes
- If the PC turns off mid-download, restart the app and press Start/Resume; downloads continue from `.part` progress.
- Zoom delete is a separate explicit action and only available for verified files.
