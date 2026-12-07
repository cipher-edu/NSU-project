#!/usr/bin/env bash
# Kundalik yangilash: Telegram kanalidan yangiliklarni olib, saytni qayta quradi.
# Cron orqali ishlaydi; qo'lda:  bash scripts/telegram/update.sh [kunlar=10]
set -euo pipefail
cd "$(dirname "$0")/../.."
echo "=== $(date '+%F %T') yangilash boshlandi"

# Serverdagi Node eski, shuning uchun skript konteyner ichida ishlaydi.
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:22-alpine \
  node scripts/telegram/fetch.mjs "${1:-10}"

docker compose up -d --build --quiet-pull 2>&1 | tail -4
docker image prune -f --filter label=app=navdu-web >/dev/null

sleep 5
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3060/news)
echo "=== $(date '+%F %T') tugadi, /news -> $code"
[ "$code" = 200 ]
