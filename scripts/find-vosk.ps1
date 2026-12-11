<#
.SYNOPSIS
    Locate (optionally download) the small English Vosk model.

.DESCRIPTION
    The model is ~41 MB and runs on CPU with word-level timestamps. It is the
    default transcriber for the Docker-free path. Prints the model directory or
    exits 1 when it is missing and -Download was not passed.

.EXAMPLE
    $model = & .\scripts\find-vosk.ps1 -Download
#>
param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [switch]$Download
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path $RepoRoot).Path
$modelsDir = Join-Path $RepoRoot ".dev\models"
$modelDir = Join-Path $modelsDir "vosk-model-small-en-us-0.15"

function Test-Model([string]$path) {
    return (Test-Path (Join-Path $path "am")) -or (Test-Path (Join-Path $path "conf"))
}

if (Test-Model $modelDir) {
    Write-Output $modelDir
    exit 0
}

if (-not $Download) {
    Write-Host "[--] Vosk model not found at .dev\models." -ForegroundColor Yellow
    Write-Host "    Re-run with -Download, or fetch it manually:" -ForegroundColor DarkGray
    Write-Host "    https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip" -ForegroundColor DarkGray
    exit 1
}

New-Item -ItemType Directory -Force -Path $modelsDir | Out-Null
$zip = Join-Path $modelsDir "vosk-model-small-en-us-0.15.zip"
$url = "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip"

if (-not (Test-Path $zip)) {
    Write-Host "-> Downloading Vosk small English model (~41 MB)"
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -TimeoutSec 600
}
Write-Host "-> Extracting Vosk model"
Expand-Archive -LiteralPath $zip -DestinationPath $modelsDir -Force

if (-not (Test-Model $modelDir)) {
    throw "The Vosk archive did not produce the expected sentence-case directory."
}
Write-Output $modelDir
