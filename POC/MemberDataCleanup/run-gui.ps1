<#
.SYNOPSIS
    Starts the SUCT Member Data Cleanup backend + frontend GUI and opens the browser.
.DESCRIPTION
    Safe to re-run: only starts servers that are not already listening on their ports.
    Backend: http://127.0.0.1:8000 (API docs at /docs)
    Frontend: http://127.0.0.1:5173
.EXAMPLE
    .\run-gui.ps1
.EXAMPLE
    .\run-gui.ps1 -NoBrowser
.EXAMPLE
    .\run-gui.ps1 -Stop
#>
param(
    [switch] $NoBrowser,
    [switch] $Stop
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendPort = 8000
$frontendPort = 5173
$npm = 'C:\Program Files\nodejs\npm.cmd'

function Test-Port([int] $port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

if ($Stop) {
    # uvicorn --reload and Vite can leave child processes holding a port after the
    # parent exits, so stop the listeners, their children, and any orphaned servers.
    $targets = [System.Collections.Generic.HashSet[int]]::new()
    foreach ($port in @($backendPort, $frontendPort)) {
        $pids = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($procId in $pids) {
            [void] $targets.Add($procId)
            Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $procId } |
                ForEach-Object { [void] $targets.Add($_.ProcessId) }
        }
    }
    Get-CimInstance Win32_Process | Where-Object {
        $_.CommandLine -and (
            $_.CommandLine -like '*uvicorn backend.app.main:app*' -or
            $_.CommandLine -like '*vite\bin\vite.js*'
        )
    } | ForEach-Object { [void] $targets.Add($_.ProcessId) }
    foreach ($procId in $targets) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        Write-Host "Stopped process $procId"
    }
    return
}

if (-not (Test-Path "$root\.venv\Scripts\python.exe")) {
    Write-Host "Python virtual environment not found. Run first:" -ForegroundColor Red
    Write-Host "  python -m venv .venv" -ForegroundColor Red
    Write-Host "  .\.venv\Scripts\python -m pip install -r requirements.txt" -ForegroundColor Red
    exit 1
}

if (-not (Test-Port $backendPort)) {
    Write-Host "Starting backend API on http://127.0.0.1:$backendPort ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit -Command `"cd '$root'; .\.venv\Scripts\python -m uvicorn backend.app.main:app --reload --port $backendPort`""
} else {
    Write-Host "Backend API already running on port $backendPort."
}

if (-not (Test-Port $frontendPort)) {
    if (-not (Test-Path "$root\frontend\node_modules")) {
        Write-Host "Installing frontend dependencies (first run)..." -ForegroundColor Yellow
        Push-Location "$root\frontend"
        try { & $npm install } finally { Pop-Location }
    }
    Write-Host "Starting frontend GUI on http://127.0.0.1:$frontendPort ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit -Command `"cd '$root\frontend'; & '$npm' run dev -- --host 127.0.0.1`""
} else {
    Write-Host "Frontend GUI already running on port $frontendPort."
}

Start-Sleep -Seconds 3
if (-not $NoBrowser) {
    Start-Process "http://127.0.0.1:$frontendPort"
}
Write-Host "GUI: http://127.0.0.1:$frontendPort  |  API docs: http://127.0.0.1:$backendPort/docs" -ForegroundColor Green
