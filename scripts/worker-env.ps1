<#
.SYNOPSIS
    Set the environment variables for the Docker-free worker.

.DESCRIPTION
    Dot-source this file from other scripts. It points the worker at the local
    Postgres cluster, a filesystem storage root, the bundled FFmpeg binary and
    (when present) the Vosk model, and enables in-process Celery tasks so no
    Redis server is required.

.EXAMPLE
    . .\scripts\worker-env.ps1 -RepoRoot (Get-Location).Path -Ffmpeg C:\...\ffmpeg.exe
#>
param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [int]$DbPort = 55432,
    [string]$Ffmpeg = "",
    [string]$VoskModel = "",
    [string]$PublicBaseUrl = "http://clipforge.localhost:4317"
)

$RepoRoot = (Resolve-Path $RepoRoot).Path
$DevDir = Join-Path $RepoRoot ".dev"
$StorageDir = Join-Path $DevDir "storage"
$DataDir = Join-Path $DevDir "worker"
$ToolsDir = Join-Path $DevDir "tools"

New-Item -ItemType Directory -Force -Path $StorageDir, $DataDir, $ToolsDir, (Join-Path $DevDir "log") | Out-Null

$env:APP_ENV = "development"
$env:DATABASE_URL = "postgresql+pg8000://clipforge@127.0.0.1:$DbPort/clipforge"
$env:DATA_DIR = $DataDir
$env:STORAGE_BACKEND = "local"
$env:LOCAL_STORAGE_DIR = $StorageDir
$env:PUBLIC_BASE_URL = $PublicBaseUrl
$env:VIDEO_ENCODER = "libx264"
$env:LLM_BACKEND = "heuristic"
$env:LLM_FALLBACK_HEURISTIC = "true"
$env:THUMBNAIL_PROVIDER = "pillow"
$env:DIARIZATION_BACKEND = "noop"
$env:REFRAME_MODE = "center"
$env:TASK_ALWAYS_EAGER = "true"
$env:WORKER_API_TOKEN = "change-me-in-production"
$env:CORS_ORIGINS = "$PublicBaseUrl,http://127.0.0.1:4317,http://localhost:4317"
$env:MAX_SOURCE_DURATION_SECONDS = "7200"

if ($Ffmpeg -and (Test-Path $Ffmpeg)) {
    $env:FFMPEG_BIN = (Resolve-Path $Ffmpeg).Path
}
else {
    # Let shutil.which() search PATH.
    $env:FFMPEG_BIN = "ffmpeg"
}

if ($VoskModel -and (Test-Path $VoskModel)) {
    $env:TRANSCRIBE_BACKEND = "vosk"
    $env:VOSK_MODEL_PATH = (Resolve-Path $VoskModel).Path
}
else {
    # Auto: use faster-whisper if importable, else Vosk if a model appears.
    $env:TRANSCRIBE_BACKEND = "auto"
    Remove-Item Env:\VOSK_MODEL_PATH -ErrorAction SilentlyContinue
}
