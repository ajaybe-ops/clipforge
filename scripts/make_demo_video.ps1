# Generate a synthetic 4-minute source video for the offline demo.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/make_demo_video.ps1
$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..")
New-Item -ItemType Directory -Force -Path "examples" | Out-Null

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Error "ffmpeg is not on PATH. Install it or use the Docker worker."
  exit 1
}

ffmpeg -y `
  -f lavfi -i "testsrc2=size=1280x720:rate=30" `
  -f lavfi -i "sine=frequency=440:sample_rate=48000" `
  -t 240 `
  -c:v libx264 -preset veryfast -crf 28 -pix_fmt yuv420p `
  -c:a aac -b:a 128k `
  examples/demo-source.mp4

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "OK examples/demo-source.mp4"
Write-Host "Next: clipforge process examples/demo-source.mp4 --out examples/output --mock-transcribe --mock-llm --clips 3"
