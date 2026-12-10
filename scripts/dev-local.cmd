@echo off
REM Runs scripts\dev.ps1 and drops the `--` that pnpm forwards verbatim.
REM Lets both of these work:
REM   pnpm dev:local -NoSeed
REM   pnpm dev:local -- -NoSeed
setlocal
set "SCRIPT_DIR=%~dp0"
set "PS_ARGS="
:collect
if "%~1"=="" goto run
if "%~1"=="--" (
  shift
  goto collect
)
set "PS_ARGS=%PS_ARGS% %~1"
shift
goto collect
:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%dev.ps1" %PS_ARGS%
endlocal
