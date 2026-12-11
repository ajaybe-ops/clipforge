<#
.SYNOPSIS
    Run the FastAPI worker in Docker-free local mode.

.DESCRIPTION
    Uses the project-local Postgres cluster, filesystem storage, in-process
    Celery tasks, a cached FFmpeg binary and Vosk transcription. No Redis,
    MinIO, Docker or faster-whisper required.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts/run-worker.ps1
    powershell -ExecutionPolicy Bypass -File scripts/run-worker.ps1 -DownloadModel
#>
param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [int]$DbPort = 55432,
    [int]$Port = 8001,
    [string]$Python = "",
    [string]$Ffmpeg = "",
    [string]$VoskModel = "",
    [switch]$DownloadModel
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path $RepoRoot).Path

if (-not $Python) {
    $Python = & (Join-Path $PSScriptRoot "find-python.ps1")
}
if (-not $Ffmpeg) {
    $Ffmpeg = & (Join-Path $PSScriptRoot "find-ffmpeg.ps1") -RepoRoot $RepoRoot
}
if (-not $VoskModel) {
    try {
        $VoskModel = & (Join-Path $PSScriptRoot "find-vosk.ps1") -RepoRoot $RepoRoot -Download:$DownloadModel
    }
    catch {
        Write-Host "[--] Continuing without Vosk; transcription will report unavailable." -ForegroundColor Yellow
        $VoskModel = ""
    }
}

. (Join-Path $PSScriptRoot "worker-env.ps1") -RepoRoot $RepoRoot -DbPort $DbPort -Ffmpeg $Ffmpeg -VoskModel $VoskModel

Write-Host "ClipForge worker -> http://127.0.0.1:$Port" -ForegroundColor Green
Write-Host "  database:      $env:DATABASE_URL"
Write-Host "  storage:       $env:LOCAL_STORAGE_DIR"
Write-Host "  ffmpeg:        $env:FFMPEG_BIN"
Write-Host "  transcription: $env:TRANSCRIBE_BACKEND"
Write-Host ""

Push-Location $RepoRoot
try {
    & $Python -m uvicorn clipforge_worker.api:app `
        --app-dir (Join-Path $RepoRoot "apps\worker") `
        --host 127.0.0.1 `
        --port $Port
}
finally {
    Pop-Location
}
