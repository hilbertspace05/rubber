#!/usr/bin/env bash
# Regenerates the plugin icons from resources/icon.svg.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "rsvg-convert not found (install librsvg2-bin)." >&2
  exit 1
fi

for size in 20 25 30 35 40; do
  case $size in
    20) name=icon.png ;;
    25) name=icon@1.25x.png ;;
    30) name=icon@1.5x.png ;;
    35) name=icon@1.75x.png ;;
    40) name=icon@2x.png ;;
  esac
  rsvg-convert -w "$size" -h "$size" resources/icon.svg -o "resources/light/$name"
  rsvg-convert -w "$size" -h "$size" resources/icon.svg -o "resources/dark/$name"
done

for size in 120 180 240; do
  case $size in
    120) name=icon.png ;;
    180) name=icon@1.5x.png ;;
    240) name=icon@2x.png ;;
  esac
  rsvg-convert -w "$size" -h "$size" resources/icon.svg -o "resources/store/icons/$name"
done

echo "icons updated"
