#!/usr/bin/env bash
# Builds both plugin packages:
#   dist/rubber-auto.plugin   (system plugin, automatic conversion)
#   dist/rubber-panel.plugin  (optional panel)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

mkdir -p dist
rm -f dist/*.plugin

# --- automatic (system) plugin -------------------------------------------
zip -r -q dist/rubber-auto.plugin \
  config.json \
  index.html \
  README.md \
  CHANGELOG.md \
  scripts/sdk-loader.js \
  scripts/latex.js \
  scripts/doc.js \
  scripts/auto.js \
  resources/light \
  resources/dark

# --- optional panel plugin ----------------------------------------------
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cp panel/config.json "$tmp/config.json"
sed \
  -e 's|\.\./scripts/|scripts/|g' \
  -e 's|\.\./styles/|styles/|g' \
  -e 's|\.\./vendor/|vendor/|g' \
  -e 's|\.\./resources/|resources/|g' \
  panel/index.html > "$tmp/index.html"

mkdir -p "$tmp/scripts" "$tmp/styles"
cp scripts/sdk-loader.js scripts/latex.js scripts/doc.js scripts/i18n.js scripts/panel.js "$tmp/scripts/"
cp styles/panel.css "$tmp/styles/"
cp -r vendor resources "$tmp/"
cp README.md CHANGELOG.md "$tmp/"

(cd "$tmp" && zip -r -q "$root/dist/rubber-panel.plugin" .)

echo "created dist/rubber-auto.plugin"
echo "created dist/rubber-panel.plugin"
