$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$venv = Join-Path $backend ".venv"
$python = Join-Path $venv "Scripts\python.exe"
if (-not (Test-Path $python)) {
  Write-Host "Creating venv..."
  python -m venv $venv
}
& $python -m pip install -r (Join-Path $backend "requirements.txt")
Write-Host "Starting Zoom Recording Downloader on http://localhost:8010"
& $python -m uvicorn app.main:app --reload --port 8010 --app-dir $backend
