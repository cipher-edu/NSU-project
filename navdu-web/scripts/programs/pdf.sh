#!/usr/bin/env bash
# PDF fayllarni qayta yaratadi (dastur matnlari o'zgarganda).
set -euo pipefail
cd "$(dirname "$0")/../.."
docker build -q -t navdu-pdf - >/dev/null <<'D'
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends libpango-1.0-0 libpangoft2-1.0-0 fonts-dejavu-core && pip install --no-cache-dir weasyprint
D
docker run --rm --network none -u "$(id -u):$(id -g)" -e XDG_CACHE_HOME=/tmp -v "$PWD":/app -w /app navdu-pdf python -P scripts/programs/pdf.py
