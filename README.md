# NSU-project — Navoiy davlat universiteti sayti va admin paneli

| Papka | Vazifasi | Texnologiya | Port |
|---|---|---|---|
| `navdu-web/` | Sayt (UZ / RU / EN). Kontentni admin API'dan oladi; API ishlamasa `src/content/*.json` zaxirasi | Next.js 16 | 3060 |
| `navdu-admin/` | Admin panel + REST API: menyu, bosh sahifa, footer, sahifalar (blok konstruktori), yangiliklar, ta'lim dasturlari, arizalar, media, interfeys matnlari, foydalanuvchilar, audit | Next.js 15, PostgreSQL, Drizzle | 3100 |

**Arxitektura (diagrammalar, ma'lumot oqimlari, baza, API, xavfsizlik): [`ARCHITECTURE.md`](ARCHITECTURE.md).**
Jamoa shartnomasi: [`navdu-admin/docs/NAVDU-CONTRACT.md`](navdu-admin/docs/NAVDU-CONTRACT.md).

## Docker'da ishga tushirish

```bash
docker compose up -d --build
```

- Sayt: http://localhost:3060
- Admin: http://localhost:3100 (login `OWNER_LOGIN`, parol `OWNER_PASSWORD` — `.env` dan)

`migrate` servisi birinchi ishga tushishda bazani yaratadi va `navdu-web` kontenti bilan to'ldiradi (104 sahifa, menyu, 283 interfeys matni, yangiliklar, 83 dastur, media).

## Lokal ishlab chiqish

```bash
# baza
docker run -d --name navdu-dev-db -e POSTGRES_USER=navdu -e POSTGRES_PASSWORD=navdu -e POSTGRES_DB=navdu -p 127.0.0.1:5434:5432 postgres:16-alpine
# admin
cd navdu-admin && npm install && npm run db:migrate && npm run db:seed && npm run db:owner -- --login owner --name Administrator && npm run dev
# sayt
cd navdu-web && npm install && npx next dev -p 3060
```

Muhit o'zgaruvchilari: `navdu-admin/.env.local`, `navdu-web/.env.local`, Docker uchun ildizdagi `.env` (namuna: `.env.example`).

## Qanday ishlaydi

1. Admin'da o'zgarish saqlanadi (sahifalar uchun — "E'lon qilish").
2. Admin `SITE_REVALIDATE_URL` ga xabar beradi, sayt keshini tozalaydi.
3. Sayt keyingi so'rovda yangi kontentni admin API'dan oladi.
4. Saytdagi ariza formasi → `/api/apply` → admin "Arizalar" (+ Telegram, sozlamalarda yoqilsa).
