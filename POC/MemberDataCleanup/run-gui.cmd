@echo off
REM Double-clickable launcher for the SUCT Member Data Cleanup GUI.
REM Wraps run-gui.ps1 so PowerShell execution policy does not block it.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-gui.ps1" %*
if errorlevel 1 pause
