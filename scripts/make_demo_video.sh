#!/usr/bin/env bash
# Generate a synthetic 4-minute source video for the offline demo.
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p examples

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "✗ ffmpeg is not on PATH. Install it or use the Docker worker." >&2
  exit 1
fi

ffmpeg -y \
  -f lavfi -i "testsrc2=size=1280x720:rate=30" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000" \
  -t 240 \
  -c:v libx264 -preset veryfast -crf 28 -pix_fmt yuv420p \
  -c:a aac -b:a 128k \
  examples/demo-source.mp4

echo "✓ examples/demo-source.mp4"
echo "Next: clipforge process examples/demo-source.mp4 --out examples/output --mock-transcribe --mock-llm --clips 3"
