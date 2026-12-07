#!/usr/bin/env bash
# cPanel uchun yangi versiya yig'adi: ~/navdu-releases/navdu-cpanel-<sana-vaqt>.zip
# Ishga tushirish:  bash scripts/cpanel/release.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
dest="${RELEASE_DIR:-$HOME/navdu-releases}"
zip="$dest/navdu-cpanel-$(date +%Y%m%d-%H%M%S).zip"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$dest"

# Loyiha papkasiga tegmaslik uchun vaqtinchalik nusxada quriladi.
tar --exclude=./node_modules --exclude=./.next --exclude=./.claude --exclude=./update.log -cf - . | tar -xf - -C "$tmp"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e STATIC_EXPORT=1 -e NEXT_TELEMETRY_DISABLED=1 \
  -v "$tmp":/app -w /app node:22-alpine sh -c 'npm ci --no-audit --no-fund && npm run build'
cp scripts/cpanel/htaccess "$tmp/out/.htaccess"

python3 -I - "$tmp/out" "$zip" <<'PY'
import os, sys, zipfile
root, target = sys.argv[1:]
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    for d, _, files in os.walk(root):
        for f in files:
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, root))
PY
echo "Tayyor: $zip"
