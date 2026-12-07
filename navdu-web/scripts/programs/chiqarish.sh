#!/usr/bin/env bash
# ~/navdu-dasturlar dagi o'zgarishlarni jonli saytga chiqaradi (avval zaxira oladi).
set -euo pipefail
D="$HOME/navdu-dasturlar"; L=/var/www/navdu-web; T=$(date +%Y%m%d-%H%M)
tar -C /var/www -czf "$HOME/navdu-backup-$T-dasturlargacha.tar.gz" --exclude=node_modules --exclude=.next --exclude='*.rar' navdu-web
docker tag navdu-web:latest navdu-web:dasturlargacha
rsync -a --exclude .src --exclude '*.rar' --exclude __pycache__ --exclude update.log --exclude node_modules --exclude .next "$D/" "$L/"
cd "$L"
docker compose up -d --build
sleep 6
for u in /pages/admissions/bachelor /ru/pages/education/master/tarix /en/pages/education/bachelor/biologiya /files/programs/ru/bachelor-biologiya.pdf /news; do
  echo "$u -> $(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3060$u")"
done
echo "Zaxira: $HOME/navdu-backup-$T-dasturlargacha.tar.gz, obraz navdu-web:dasturlargacha"
