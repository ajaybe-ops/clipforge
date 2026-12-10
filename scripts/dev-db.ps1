<#
.SYNOPSIS
    Manage a project-local PostgreSQL cluster for ClipForge.

.DESCRIPTION
    Gives Windows (and any machine without Docker) a real Postgres without
    touching an existing server or needing a password: the cluster lives in
    .dev/pgdata, listens only on 127.0.0.1, and uses trust auth for local use.

    Every `start` also applies the SQL migrations, so the schema is always
    current and the command is idempotent.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts/dev-db.ps1
    powershell -ExecutionPolicy Bypass -File scripts/dev-db.ps1 -Seed
    powershell -ExecutionPolicy Bypass -File scripts/dev-db.ps1 -Action stop
    powershell -ExecutionPolicy Bypass -File scripts/dev-db.ps1 -Action reset
#>
param(
    [ValidateSet("start", "stop", "status", "reset")]
    [string]$Action = "start",

    # Load the demo projects after migrating.
    [switch]$Seed,

    [int]$Port = 55432
)

$ErrorActionPreference = "Stop"

# Migrations are idempotent and emit NOTICE lines on re-run; keep the output
# readable without hiding real errors.
$env:PGOPTIONS = "-c client_min_messages=warning"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$DevDir = Join-Path $RepoRoot ".dev"
$DataDir = Join-Path $DevDir "pgdata"
$LogDir = Join-Path $DevDir "log"
$MigrationsDir = Join-Path $RepoRoot "infra\db\migrations"
$SeedFile = Join-Path $PSScriptRoot "seed_demo.sql"
$DbName = "clipforge"
$DbUser = "clipforge"

function Find-PgBin {
    $candidates = @()
    if ($env:PG_BIN) { $candidates += $env:PG_BIN }

    $onPath = Get-Command pg_ctl -ErrorAction SilentlyContinue
    if ($onPath) { $candidates += Split-Path -Parent $onPath.Source }

    foreach ($root in @("C:\Program Files\PostgreSQL", "C:\Program Files (x86)\PostgreSQL")) {
        if (-not (Test-Path $root)) { continue }
        $candidates += Get-ChildItem $root -Directory |
            Sort-Object { [int]($_.Name -replace "\D", "0") } -Descending |
            ForEach-Object { Join-Path $_.FullName "bin" }
    }

    foreach ($candidate in $candidates) {
        if (Test-Path (Join-Path $candidate "pg_ctl.exe")) { return $candidate }
    }

    throw "PostgreSQL binaries not found. Install PostgreSQL 14+ (winget install PostgreSQL.PostgreSQL.16) or set `$env:PG_BIN."
}

$PgBin = Find-PgBin
$PgCtl = Join-Path $PgBin "pg_ctl.exe"
$Psql = Join-Path $PgBin "psql.exe"
$Createdb = Join-Path $PgBin "createdb.exe"
$Initdb = Join-Path $PgBin "initdb.exe"
$PgIsReady = Join-Path $PgBin "pg_isready.exe"
$PgServer = Join-Path $PgBin "postgres.exe"

function Test-PgRunning {
    & $PgIsReady -h 127.0.0.1 -p $Port -U $DbUser *> $null
    return $LASTEXITCODE -eq 0
}

# Launch a command through WMI so it is fully detached: no console handle is
# inherited, which keeps terminals, IDE tasks and CI runners from waiting on
# the database to exit.
function Start-Detached {
    param([string]$CommandLine, [string]$FailureMessage)

    $result = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
        CommandLine = $CommandLine
    }
    if ($result.ReturnValue -ne 0) {
        throw "$FailureMessage (WMI code $($result.ReturnValue))"
    }
    return $result.ProcessId
}

function Invoke-Psql {
    param([string]$Database, [string[]]$PsqlArgs, [string]$FailureMessage)

    $errorLog = Join-Path $DevDir "psql.stderr.log"
    & $Psql -h 127.0.0.1 -p $Port -U $DbUser -d $Database -v ON_ERROR_STOP=1 -q @PsqlArgs 2> $errorLog

    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $errorLog) { Get-Content $errorLog | Write-Host }
        throw $FailureMessage
    }
}

function Start-Cluster {
    if (Test-PgRunning) {
        Write-Host "[ok] Postgres already listening on 127.0.0.1:$Port"
    }
    else {
        New-Item -ItemType Directory -Force -Path $DevDir, $LogDir | Out-Null

        if (-not (Test-Path (Join-Path $DataDir "PG_VERSION"))) {
            Write-Host "-> Creating a local cluster in .dev/pgdata"
            & $Initdb -D $DataDir -U $DbUser -A trust --encoding=UTF8 --locale=C *> (Join-Path $DevDir "initdb.log")
            if ($LASTEXITCODE -ne 0) { throw "initdb failed. See .dev/initdb.log" }
        }

        # A crash or a killed terminal can leave a lock file behind.
        $pidFile = Join-Path $DataDir "postmaster.pid"
        if (Test-Path $pidFile) {
            $stalePid = (Get-Content $pidFile -TotalCount 1).Trim()
            if (-not (Get-Process -Id $stalePid -ErrorAction SilentlyContinue)) {
                Remove-Item $pidFile -Force
            }
        }

        Write-Host "-> Starting Postgres on 127.0.0.1:$Port"
        $serverCommand = '"{0}" -D "{1}" -p {2} -c listen_addresses=127.0.0.1 -c logging_collector=on -c log_directory="{3}" -c log_filename="postgres.log"' -f `
            $PgServer, $DataDir, $Port, $LogDir
        Start-Detached -CommandLine $serverCommand -FailureMessage "Postgres failed to start" | Out-Null

        for ($i = 0; $i -lt 80; $i++) {
            if (Test-PgRunning) { break }
            Start-Sleep -Milliseconds 250
        }
        if (-not (Test-PgRunning)) {
            throw "Postgres did not accept connections. Check $(Join-Path $LogDir 'postgres.log')"
        }
        Write-Host "[ok] Postgres ready"
    }

    $exists = ((& $Psql -h 127.0.0.1 -p $Port -U $DbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$DbName'") | Out-String).Trim()
    if ($exists -ne "1") {
        Write-Host "-> Creating database '$DbName'"
        & $Createdb -h 127.0.0.1 -p $Port -U $DbUser $DbName
        if ($LASTEXITCODE -ne 0) { throw "Could not create the '$DbName' database" }
    }

    Write-Host "-> Applying migrations"
    Get-ChildItem $MigrationsDir -Filter *.sql | Sort-Object Name | ForEach-Object {
        Invoke-Psql -Database $DbName -PsqlArgs @("-f", $_.FullName) -FailureMessage "Migration failed: $($_.Name)"
    }

    if ($Seed) {
        Write-Host "-> Seeding demo projects"
        Invoke-Psql -Database $DbName -PsqlArgs @("-f", $SeedFile) -FailureMessage "Seed failed"
    }

    Write-Host ""
    Write-Host "DATABASE_URL=postgresql://$DbUser@127.0.0.1:$Port/$DbName"
    Write-Host "Stop it later with: pnpm db:local -- -Action stop"
}

function Stop-Cluster {
    $pidFile = Join-Path $DataDir "postmaster.pid"
    if (-not (Test-Path $pidFile)) {
        Write-Host "No local ClipForge cluster is running."
        return
    }

    $serverPid = (Get-Content $pidFile -TotalCount 1).Trim()

    if (Test-PgRunning) {
        Start-Detached -CommandLine ('"{0}" -D "{1}" stop -m fast' -f $PgCtl, $DataDir) -FailureMessage "Could not ask Postgres to stop" | Out-Null
        for ($i = 0; $i -lt 40; $i++) {
            if (-not (Test-PgRunning)) { break }
            Start-Sleep -Milliseconds 250
        }
    }

    if (Test-PgRunning -and $serverPid) {
        taskkill /PID $serverPid /F *> $null
        Write-Host "[--] Forced shutdown; no data was lost (WAL recovery on next start)."
    }
    else {
        Write-Host "[ok] Postgres stopped"
    }

    if ((Test-Path $pidFile) -and -not (Test-PgRunning)) {
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
}

switch ($Action) {
    "start" { Start-Cluster }
    "stop" { Stop-Cluster }
    "reset" {
        Stop-Cluster
        if (Test-Path $DevDir) { Remove-Item -Recurse -Force $DevDir }
        Write-Host "[ok] Local cluster removed"
        Start-Cluster
    }
    "status" {
        if (Test-PgRunning) {
            $version = ((& $Psql -h 127.0.0.1 -p $Port -U $DbUser -d postgres -tAc "SHOW server_version") | Out-String).Trim()
            Write-Host "[ok] Running on 127.0.0.1:$Port (PostgreSQL $version)"
            Write-Host "  DATABASE_URL=postgresql://$DbUser@127.0.0.1:$Port/$DbName"
        }
        else {
            Write-Host "[--] Not running. Start it with: pnpm db:local"
        }
    }
}
