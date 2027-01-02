"""Fetch SUCT member-management source files from Google Drive into a local folder.

Setup: copy .env.example to .env, put OAuth client_secret.json in secrets/, then:
    python scripts/gdrive_fetch.py auth      # one-time sign-in with the account that has access
    python scripts/gdrive_fetch.py check     # verify access to folders / sheet
    python scripts/gdrive_fetch.py fetch     # download form images + volunteers workbook

Credentials, tokens, and downloaded files stay local and are git-ignored.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SCOPES = [
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/spreadsheets.readonly",
]

NATIVE_EXPORT_MIME = {
    "application/vnd.google-apps.spreadsheet": (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".xlsx",
    ),
    "application/vnd.google-apps.document": ("application/pdf", ".pdf"),
    "application/vnd.google-apps.presentation": ("application/pdf", ".pdf"),
}


def get_credentials():
    """Return service-account credentials if configured, otherwise OAuth installed-app credentials."""
    from google.auth.transport.requests import Request
    from google.oauth2 import service_account
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow

    import os

    sa_env = os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE")
    if sa_env:
        sa_path = Path(sa_env)
        if not sa_path.is_absolute():
            sa_path = BASE_DIR / sa_path
        return service_account.Credentials.from_service_account_file(str(sa_path), scopes=SCOPES)

    secret_env = os.getenv("GOOGLE_CLIENT_SECRET_FILE", "secrets/client_secret.json")
    token_env = os.getenv("GOOGLE_TOKEN_FILE", "secrets/token.json")
    secret_path = Path(secret_env)
    token_path = Path(token_env)
    if not secret_path.is_absolute():
        secret_path = BASE_DIR / secret_path
    if not token_path.is_absolute():
        token_path = BASE_DIR / token_path

    creds = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)
    if creds and creds.valid:
        return creds
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        token_path.parent.mkdir(parents=True, exist_ok=True)
        token_path.write_text(creds.to_json(), encoding="utf-8")
        return creds

    if not secret_path.exists():
        raise SystemExit(
            f"OAuth client secret not found at {secret_path}.\n"
            "Create an OAuth Desktop client in Google Cloud Console, download the JSON, "
            "and save it there (or set GOOGLE_CLIENT_SECRET_FILE in .env)."
        )
    flow = InstalledAppFlow.from_client_secrets_file(str(secret_path), SCOPES)
    creds = flow.run_local_server(port=0)
    token_path.parent.mkdir(parents=True, exist_ok=True)
    token_path.write_text(creds.to_json(), encoding="utf-8")
    return creds


def drive_service():
    from googleapiclient.discovery import build

    return build("drive", "v3", credentials=get_credentials(), cache_discovery=False)


def folder_ids() -> list[str]:
    import os

    return [
        value.strip()
        for key in ("GDRIVE_FORM_FOLDER_1", "GDRIVE_FORM_FOLDER_2")
        if (value := os.getenv(key, ""))
    ]


def resolve_shortcut(service, file: dict) -> dict:
    if file.get("mimeType") == "application/vnd.google-apps.shortcut":
        target_id = file.get("shortcutDetails", {}).get("targetId")
        if target_id:
            return service.files().get(fileId=target_id, fields="id,name,mimeType,modifiedTime,size").execute()
    return file


def list_children(service, folder_id: str) -> list[dict]:
    from googleapiclient.errors import HttpError

    items = []
    page_token = None
    query = f"'{folder_id}' in parents and trashed = false"
    while True:
        try:
            response = (
                service.files()
                .list(
                    q=query,
                    fields="nextPageToken, files(id,name,mimeType,modifiedTime,size,shortcutDetails)",
                    pageSize=1000,
                    pageToken=page_token,
                    supportsAllDrives=True,
                    includeItemsFromAllDrives=True,
                )
                .execute()
            )
        except HttpError as exc:
            raise SystemExit(f"Cannot list folder {folder_id}: {exc}")
        items.extend(response.get("files", []))
        page_token = response.get("nextPageToken")
        if not page_token:
            break
    return items


def download_file(service, file: dict, dest_dir: Path, manifest: dict) -> None:
    from googleapiclient.http import MediaIoBaseDownload

    file = resolve_shortcut(service, file)
    file_id = file["id"]
    name = file["name"]
    mime = file.get("mimeType", "")
    modified = file.get("modifiedTime", "")

    if mime == "application/vnd.google-apps.folder":
        sub_dir = dest_dir / name
        sub_dir.mkdir(parents=True, exist_ok=True)
        for child in list_children(service, file_id):
            download_file(service, child, sub_dir, manifest)
        return

    if mime in NATIVE_EXPORT_MIME:
        export_mime, ext = NATIVE_EXPORT_MIME[mime]
        filename = name if name.lower().endswith(ext) else f"{name}{ext}"
        request = service.files().export_media(fileId=file_id, mimeType=export_mime)
    else:
        filename = name
        request = service.files().get_media(fileId=file_id, supportsAllDrives=True)

    dest = dest_dir / filename
    key = f"{dest.relative_to(BASE_DIR).as_posix()}"
    if dest.exists() and manifest.get(key) == modified:
        print(f"  unchanged: {key}")
        return

    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open("wb") as fh:
        downloader = MediaIoBaseDownload(fh, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()
    manifest[key] = modified
    print(f"  saved:     {key} ({dest.stat().st_size:,} bytes)")


def cmd_auth(_args) -> None:
    creds = get_credentials()
    print("Authentication OK:", "service account" if hasattr(creds, "service_account_email") else "OAuth user")


def cmd_check(_args) -> None:
    import os

    service = drive_service()
    about = service.about().get(fields="user(displayName,emailAddress)").execute()
    user = about.get("user", {})
    print(f"Authenticated as: {user.get('displayName', '?')} <{user.get('emailAddress', '?')}>")

    for fid in folder_ids():
        info = service.files().get(fileId=fid, fields="id,name,mimeType", supportsAllDrives=True).execute()
        children = list_children(service, fid)
        print(f"Folder {fid}: {info.get('name')} ({len(children)} items)")
        for child in children[:15]:
            print(f"  - {child['name']} [{child['mimeType']}]")
        if len(children) > 15:
            print(f"  ... and {len(children) - 15} more")

    sheet_id = os.getenv("GDRIVE_VOLUNTEERS_SHEET_ID", "").strip()
    if sheet_id:
        info = service.files().get(fileId=sheet_id, fields="id,name,mimeType", supportsAllDrives=True).execute()
        print(f"Sheet  {sheet_id}: {info.get('name')} [{info.get('mimeType')}]")


def cmd_fetch(_args) -> None:
    import os

    service = drive_service()
    raw_dir_env = os.getenv("GDRIVE_RAW_DIR", "data/raw/gdrive")
    raw_dir = Path(raw_dir_env)
    if not raw_dir.is_absolute():
        raw_dir = BASE_DIR / raw_dir
    raw_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = raw_dir / ".manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}

    for fid in folder_ids():
        info = service.files().get(fileId=fid, fields="id,name,mimeType", supportsAllDrives=True).execute()
        folder_name = info.get("name", fid)
        print(f"Downloading folder '{folder_name}' ({fid}) ...")
        dest_dir = raw_dir / folder_name
        dest_dir.mkdir(parents=True, exist_ok=True)
        for child in list_children(service, fid):
            download_file(service, child, dest_dir, manifest)

    sheet_id = os.getenv("GDRIVE_VOLUNTEERS_SHEET_ID", "").strip()
    if sheet_id:
        info = service.files().get(fileId=sheet_id, fields="id,name,modifiedTime", supportsAllDrives=True).execute()
        dest = raw_dir / "volunteers.xlsx"
        key = dest.relative_to(BASE_DIR).as_posix()
        modified = info.get("modifiedTime", "")
        if dest.exists() and manifest.get(key) == modified:
            print(f"  unchanged: {key}")
        else:
            from googleapiclient.http import MediaIoBaseDownload

            request = service.files().export_media(
                fileId=sheet_id,
                mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            with dest.open("wb") as fh:
                downloader = MediaIoBaseDownload(fh, request)
                done = False
                while not done:
                    _, done = downloader.next_chunk()
            manifest[key] = modified
            print(f"  saved:     {key} ({dest.stat().st_size:,} bytes)")

    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("Done. Raw files are ignored by git.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("auth", help="Sign in and cache credentials locally")
    sub.add_parser("check", help="Check access to configured folders and sheet")
    sub.add_parser("fetch", help="Download form images and volunteers sheet")
    args = parser.parse_args()
    {"auth": cmd_auth, "check": cmd_check, "fetch": cmd_fetch}[args.command](args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(1)
