<#
.SYNOPSIS
    Locate a Python 3.10–3.12 interpreter for the worker.

.DESCRIPTION
    Prefers $env:CLIPFORGE_PYTHON / $env:PYTHON, then the per-user Windows
    installs, then `python` on PATH. Prints the executable path or exits 1.
#>
$ErrorActionPreference = "SilentlyContinue"

$candidates = New-Object System.Collections.Generic.List[string]
if ($env:CLIPFORGE_PYTHON) { $candidates.Add($env:CLIPFORGE_PYTHON) }
if ($env:PYTHON) { $candidates.Add($env:PYTHON) }

$local = $env:LOCALAPPDATA
if ($local) {
    foreach ($version in @("Python313", "Python312", "Python311", "Python310")) {
        $candidates.Add((Join-Path $local "Programs\Python\$version\python.exe"))
    }
}
$candidates.Add("C:\Python312\python.exe")
$candidates.Add("C:\Python311\python.exe")
$candidates.Add("C:\Python310\python.exe")

$onPath = Get-Command python -ErrorAction SilentlyContinue
if ($onPath) { $candidates.Add($onPath.Source) }

foreach ($candidate in $candidates) {
    if (-not $candidate -or -not (Test-Path $candidate)) { continue }
    & $candidate -c "import sys; raise SystemExit(0 if (3,10) <= sys.version_info[:2] < (3,13) else 1)" *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Output (Resolve-Path $candidate).Path
        exit 0
    }
}

Write-Host '[--] Python 3.10-3.12 not found. Install it or set $env:CLIPFORGE_PYTHON.' -ForegroundColor Yellow
exit 1
