@echo off
REM Double-clickable launcher for the Docker-free local dev server.
REM Runs scripts\dev.ps1 from the repo root with the execution policy bypassed.
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\dev.ps1"
if errorlevel 1 pause
endlocal
