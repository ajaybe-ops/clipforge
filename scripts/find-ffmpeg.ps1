<#
.SYNOPSIS
    Locate a working FFmpeg and cache it under .dev/tools.

.DESCRIPTION
    Some machines block freshly downloaded executables. If a working FFmpeg is
    already present (for example the signed build shipped with an installed
    app), this copies it into .dev/tools/ffmpeg.exe and prints that path.
    Prints nothing when none of the candidates can execute.

.EXAMPLE
    $ffmpeg = & .\scripts\find-ffmpeg.ps1
#>
param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = "SilentlyContinue"
$RepoRoot = (Resolve-Path $RepoRoot).Path
$toolsDir = Join-Path $RepoRoot ".dev\tools"
$cached = Join-Path $toolsDir "ffmpeg.exe"
New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null

$candidates = New-Object System.Collections.Generic.List[string]
if ($env:FFMPEG_BIN) { $candidates.Add($env:FFMPEG_BIN) }
if (Test-Path $cached) { $candidates.Add($cached) }

$onPath = Get-Command ffmpeg -ErrorAction SilentlyContinue
if ($onPath) { $candidates.Add($onPath.Source) }

$candidates.Add("$env:LOCALAPPDATA\Programs\Clubdeck\resources\app.asar.unpacked\node_modules\ffmpeg-static\ffmpeg.exe")
$candidates.Add("C:\ffmpeg\bin\ffmpeg.exe")
$candidates.Add("C:\Program Files\ffmpeg\bin\ffmpeg.exe")
$candidates.Add("C:\Program Files (x86)\ffmpeg\bin\ffmpeg.exe")

foreach ($candidate in $candidates) {
    if (-not $candidate -or -not (Test-Path $candidate)) { continue }
    & $candidate -version *> $null
    if ($LASTEXITCODE -ne 0) { continue }

    if ((Resolve-Path $candidate).Path -ne (Resolve-Path $cached -ErrorAction SilentlyContinue).Path) {
        try {
            Copy-Item -LiteralPath $candidate -Destination $cached -Force
        }
        catch {
            # A read-only or blocked source can still be used in place.
            Write-Output (Resolve-Path $candidate).Path
            exit 0
        }
    }
    & $cached -version *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Output $cached
        exit 0
    }
}

Write-Host '[--] No runnable FFmpeg found. Install one, or set $env:FFMPEG_BIN.' -ForegroundColor Yellow
exit 1
