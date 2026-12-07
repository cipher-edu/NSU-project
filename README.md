# NSU-project — arxitektura

Navoiy davlat universiteti (NDU / НГУ / NSU) sayti va uning admin paneli.
Holat: 2026-12-07. Sayt kontenti — menyudan footergacha — admin paneldan boshqariladi.

**Mundarija:** [1. Umumiy ko'rinish](#1-umumiy-korinish) · [2. Komponentlar](#2-komponentlar) · [3. Ma'lumot oqimlari](#3-malumot-oqimlari) · [4. Ma'lumotlar bazasi](#4-malumotlar-bazasi) · [5. API](#5-api) · [6. Admin panel](#6-admin-panel) · [7. Sayt](#7-sayt-navdu-web) · [8. Xavfsizlik](#8-xavfsizlik) · [9. Muhit o'zgaruvchilari](#9-muhit-ozgaruvchilari) · [10. Ishga tushirish va deploy](#10-ishga-tushirish-va-deploy) · [11. Papka tuzilmasi](#11-papka-tuzilmasi) · [12. Ochiq masalalar](#12-ochiq-masalalar)

---

## 1. Umumiy ko'rinish

```mermaid
flowchart LR
  subgraph Foydalanuvchilar
    V["Sayt mehmoni<br/>(abituriyent, talaba)"]
    E["Kontent muharriri<br/>(owner / admin / editor / operator)"]
  end

  subgraph Docker["Docker Compose (navdu)"]
    W["web — navdu-web<br/>Next.js 16 · :3060"]
    A["admin — navdu-admin<br/>Next.js 15 · :3100<br/>admin UI + REST API"]
    DB[("db — PostgreSQL 16<br/>volume: pgdata")]
    U[["volume: uploads<br/>yuklangan fayllar"]]
    M["migrate (bir martalik)<br/>migratsiya + seed + owner"]
  end

  TG[["Telegram Bot API<br/>(ariza xabarnomasi)"]]

  V -->|"HTTP sahifalar (uz / ru / en)"| W
  E -->|"admin UI (Server Actions)"| A
  W -->|"GET /api/v1/public/* (kesh: tag cms)"| A
  W -->|"POST /api/v1/public/leads (ariza proksisi)"| A
  A -->|"POST /api/revalidate (o'zgarishdan keyin)"| W
  A -->|"/img, /nsu, /tg, /files (surat ko'rinishi)"| W
  A --> DB
  A --> U
  A -.->|ixtiyoriy| TG
  M --> DB
```

**Asosiy g'oyalar**

| Tamoyil | Amalda |
|---|---|
| Yagona manba | Barcha kontent PostgreSQL'da; admin uni o'zgartiradi, sayt o'qiydi |
| Sayt hech qachon yiqilmaydi | API ishlamasa yoki `ADMIN_API_URL` bo'sh bo'lsa sayt `src/content/*.json` zaxirasidan ishlaydi |
| Tez sayt | Sayt javoblari Next.js data cache'da (`tag: cms`, 300 s); o'zgarishda admin keshni darhol tozalaydi |
| Uch til | Har bir matn `{ uz, ru, en }`; bo'sh tarjima → o'zbekcha ko'rsatiladi |
| Xavfsizlik | Sessiya cookie, RBAC, CSRF/Origin, rate-limit, IDS, audit, HTML sanitize, CSP |

---

## 2. Komponentlar

| Komponent | Papka | Texnologiya | Vazifa |
|---|---|---|---|
| **Sayt** | `navdu-web/` | Next.js 16.4, React 19, TypeScript | Ommaviy sayt: bosh sahifa, 104+ kontent sahifasi, fakultetlar, yangiliklar, 83 ta'lim dasturi, ariza formasi |
| **Admin panel + API** | `navdu-admin/` | Next.js 15.5, React 19, Drizzle ORM, zod 4, Tailwind 4, TipTap | Kontent boshqaruvi (UI) va REST API (`/api/v1/admin/*`, `/api/v1/public/*`) |
| **Ma'lumotlar bazasi** | Docker `db` | PostgreSQL 16 (PG13 bilan mos sxema) | Kontent, foydalanuvchilar, sessiyalar, audit, arizalar |
| **Migratsiya/seed** | Docker `migrate` | `navdu-admin` `tools` bosqichi (tsx) | Sxemani yaratadi, `navdu-web` kontentini bazaga ko'chiradi, owner akkaunti |

---

## 3. Ma'lumot oqimlari

### 3.1. Kontentni tahrirlash va saytga chiqarish

```mermaid
sequenceDiagram
  autonumber
  actor E as Muharrir
  participant A as Admin (Server Action)
  participant S as services/* (zod, RBAC)
  participant D as PostgreSQL
  participant W as Sayt (navdu-web)
  actor V as Mehmon

  E->>A: "Saqlash" (qoralama, version=N)
  A->>S: pagesService.update(actor, id, {draft, version})
  S->>S: ruxsat (pages.update) + zod + HTML sanitize
  S->>D: UPDATE … WHERE version=N → version N+1 · audit_log
  Note over S,D: version mos kelmasa → 409 CONFLICT (boshqa odam o'zgartirgan)
  E->>A: "E'lon qilish"
  A->>S: pagesService.publish → published = draft · page_versions yozuvi
  S-->>W: POST /api/revalidate (x-revalidate-secret)
  W->>W: revalidateTag("cms") + revalidatePath("/")
  V->>W: sahifani ochadi
  W->>A: GET /api/v1/public/pages?lang=uz (keshdan yoki yangidan)
  A->>D: published kontent
  W-->>V: yangi sahifa (bir necha soniyada)
```

Sahifalar ikki holatda saqlanadi: `draft` (tahrir) va `published` (saytdagi). Menyu, matnlar, yangiliklar, dasturlar va sozlamalar saqlangan zahoti saytga chiqadi.

### 3.2. Ariza (qabul formasi)

```mermaid
sequenceDiagram
  autonumber
  actor V as Abituriyent
  participant F as Sayt: ContactForm
  participant P as Sayt: POST /api/apply
  participant L as Admin: POST /api/v1/public/leads
  participant D as PostgreSQL
  participant T as Telegram

  V->>F: ism, telefon, daraja, xabar
  F->>P: JSON (+ honeypot "website")
  P->>L: server proksi (X-Forwarded-For, Idempotency-Key)
  L->>L: IDS · IP blok · rate-limit · zod
  L->>D: tranzaksiya: lead_counters → AR-2026-000001 · leads
  L-->>T: xabarnoma (telegram.notify yoqilgan bo'lsa; xato arizani to'xtatmaydi)
  L-->>P: 201 { number }
  P-->>F: "Arizangiz qabul qilindi: AR-2026-000001"
  Note over F: API ishlamasa — mailto zaxirasi (admission@nsu.uz)
```

### 3.3. Saytning ma'lumot o'qishi (zaxira bilan)

```mermaid
flowchart TB
  R["Sahifa (server komponent)"] --> C["lib/cms.ts<br/>getSite · getPages · getNewsData · getProgramsData"]
  C -->|"ADMIN_API_URL bo'sh"| J["src/content/*.json + i18n/** (zaxira)"]
  C -->|"fetch · tags cms · revalidate 300 · timeout 5 s"| API[("Admin public API")]
  API -->|"200 + tekshiruv"| OK["admin ma'lumoti"]
  API -->|"timeout / 5xx / noto'g'ri shakl"| J
  OK --> R
  J --> R
```

---

## 4. Ma'lumotlar bazasi

Sxema: `navdu-admin/src/db/schema/*.ts` (Drizzle), migratsiya `navdu-admin/drizzle/0000_init.sql`.
Umumiy ustunlar: `id uuid`, `created_at`, `updated_at`, `deleted_at` (yumshoq o'chirish → Savat), `version` (optimistik qulf).

```mermaid
erDiagram
  users ||--o{ sessions : "kiradi"
  users ||--o{ audit_log : "amal"
  users ||--o{ leads : "assigned_to"
  pages ||--o{ page_versions : "e'lon tarixi"
  navigation ||--o{ navigation : "parent_id (4 daraja)"
  lead_counters ||--o{ leads : "raqam AR-YYYY-NNNNNN"

  users { uuid id text login text role text status }
  sessions { text id_sha256 uuid user_id timestamptz expires_at }
  pages { uuid id text path jsonb draft jsonb published text status int version }
  page_versions { uuid page_id int version jsonb content text note }
  navigation { uuid id uuid parent_id jsonb label text href bool external int sort_order }
  ui_strings { text key jsonb value text group }
  news { uuid id text slug jsonb title jsonb lead jsonb html text_arr images bool is_pinned }
  programs { uuid id text level text slug text code jsonb data }
  leads { uuid id text number text kind text name text phone text status }
  settings { uuid id text key jsonb value }
  media { uuid id text path text kind text folder }
```

| Guruh | Jadvallar | Izoh |
|---|---|---|
| Tizim | `users`, `sessions`, `audit_log`, `security_incidents`, `ip_blocks` | Sessiya tokeni bazada faqat SHA-256 xeshi |
| Kontent | `pages`, `page_versions`, `navigation`, `ui_strings`, `news`, `programs`, `media`, `settings` | `pages.draft/published` = `{uz, ru, en}` → `PageContent` |
| Murojaatlar | `leads`, `lead_counters` | Raqam tranzaksiyada beriladi |

**Sozlama kalitlari (`settings.key`)**

| Kalit | Mazmuni | Saytdagi joyi |
|---|---|---|
| `site.contact` | telefon, email, qabul emaili, ariza havolasi, ijtimoiy tarmoqlar, yangilik kanallari | Footer, Header |
| `site.seo` | sayt manzili, standart OG surat | meta teglar, sitemap |
| `header.photos` | menyu bo'limlari suratlari | to'liq ekranli menyu |
| `home.sections` | bo'limlarni yashirish, raqamlar, kampus statistikasi, foydali kartalar, galereya, fakultet suratlari, vista/final surat, yangiliklar soni | Bosh sahifa |
| `telegram.notify` | yoqilgan, bot token (shifrlangan), chat ID | Ariza xabarnomasi |

**Boshlang'ich ma'lumot (seed)** — `npm run db:seed`, manba `SEED_SOURCE_DIR` (`navdu-web`):
104 sahifa · 103 menyu tuguni · 283 interfeys matni · 107 yangilik · 83 dastur (53 bakalavr + 30 magistr) · 752 media fayli · 5 sozlama.
Tarjimalar sayt bilan bir xil algoritmda (`sha1(uz).slice(0,12)` → `i18n/{ru,en}`). Seed idempotent: admin tahrirlagan yozuvlar ustidan yozilmaydi.

---

## 5. API

Javob formati: `{ data, meta? }` yoki `{ error: { code, message, fields? } }`. Kodlar: `VALIDATION 400`, `UNAUTHORIZED 401`, `FORBIDDEN 403`, `NOT_FOUND 404`, `CONFLICT 409`, `RATE_LIMIT 429`, `INTERNAL 500`.
To'liq hujjat: [`navdu-admin/docs/API.md`](navdu-admin/docs/API.md).

### 5.1. Public API (sayt uchun)

| Metod va yo'l | Javob |
|---|---|
| `GET /api/v1/public/site?lang=uz` | `{ menu, ui, contact, seo, headerPhotos, home }` — bitta so'rovda sayt "qobig'i" |
| `GET /api/v1/public/pages?lang=uz` | `Record<path, PageContent>` — faqat e'lon qilingan, yashirin bloklarsiz |
| `GET /api/v1/public/news?lang=uz` | `{ channels, posts }` — qadalganlar avval, keyin sana bo'yicha |
| `GET /api/v1/public/programs?lang=uz` | `{ bachelor: Program[], master: Program[] }` |
| `GET /api/v1/public/content-stamp` | `{ stamp }` — oxirgi o'zgarish vaqti (healthcheck ham shu) |
| `GET /api/v1/public/files/*` | Yuklangan fayllar (`/uploads/*` → shu) |
| `POST /api/v1/public/leads` | Ariza → `201 { number }` |

### 5.2. Admin API (`/api/v1/admin/*`, sessiya + ruxsat)

| Guruh | Endpointlar |
|---|---|
| Umumiy CRUD | `[resource]` (`news`, `programs`, `leads`, `navigation`, `media`, `users`): `GET/POST`, `/:id` `GET/PATCH/DELETE`, `/:id/restore`, `/bulk`, `/export` (CSV), `/reorder`, `/tree` |
| Sahifalar | `pages`, `pages/:id`, `/publish`, `/unpublish`, `/archive`, `/duplicate`, `/versions`, `/versions/:v`, `/restore-version`, `/restore`, `pages/reorder` |
| Matn va sozlamalar | `ui-strings`, `settings`, `settings/:key`, `telegram-test` |
| Tizim | `me`, `stats`, `leads-counts`, `audit-log`, `trash`, `trash/restore`, `trash/restore-bulk`, `users/:id/reset-password`, `ip-blocks`, `security-incidents`, `security/login-limits`, `media` (yuklash) |

Admin UI xizmatlarni to'g'ridan-to'g'ri **Server Actions** orqali chaqiradi (`src/app/(admin)/_lib/*-actions.ts`); REST — tashqi integratsiya va testlar uchun. Ikkalasi bitta `src/server/services` qatlamidan foydalanadi.

---

## 6. Admin panel

### 6.1. Ichki qatlamlar

```mermaid
flowchart TB
  UI["src/app/(admin)/* — ekranlar<br/>components/ui · components/admin · shell"] --> SA["_lib/*-actions.ts<br/>(Server Actions)"]
  REST["src/app/api/v1/admin/* · public/*"] --> HTTP["server/http<br/>handler · errors · validation · cache · lock"]
  SA --> SVC
  HTTP --> SVC["server/services<br/>pages · navigation · news · programs · leads<br/>ui-strings · settings · stats · trash · crud · public · revalidate"]
  HTTP --> SEC
  SA --> AUTH["server/auth<br/>session · login · password · account"]
  SEC["server/security<br/>rate-limit · ip · ids · incidents · sanitize · html · secret-box · telegram · audit"] --> SVC
  AUTH --> RBAC["server/rbac.ts"]
  SVC --> RBAC
  SVC --> DRZ["db/schema (Drizzle)"] --> PG[("PostgreSQL")]
  SVC --> UP["server/upload → UPLOAD_DIR"]
  SVC -.-> REV["revalidateSite() → sayt"]
```

### 6.2. Ekranlar (menyudan footergacha)

| Bo'lim | Yo'l | Nimani boshqaradi |
|---|---|---|
| Boshqaruv paneli | `/` | Statistika, yangi arizalar, oxirgi o'zgarishlar |
| **Sayt tuzilishi** · Menyu | `/navigation` | Header menyusi daraxti (4 daraja), UZ/RU/EN nom va tavsif, havola, tartib, bo'lim suratlari |
| Bosh sahifa | `/home` | Bo'limlar ko'rinishi, raqamlar, kampus statistikasi, foydali kartalar, galereya, fakultet suratlari, `home.*` matnlari |
| Footer va aloqa | `/footer` | Telefon, email, manzil, ijtimoiy tarmoqlar, yangilik kanallari, `footer.*` matnlari |
| **Kontent** · Sahifalar | `/pages`, `/pages/[id]` | Blok konstruktori (20 tur), til tablari, qoralama → e'lon, versiyalar, SEO |
| Fakultetlar | `/pages?prefix=/faculties` | Fakultet sahifalari |
| Yangiliklar | `/news` | Yaratish/tahrirlash, rasmlar, rukn, teglar, qadash, chop etish |
| Ta'lim dasturlari | `/programs`, `/programs/[id]` | Bakalavriat/magistratura: kod, uch tilda nom, faktlar jadvali, bo'limlar |
| Media | `/media` | Kutubxona (752 sayt fayli + yuklanganlar), sudrab-tashlab yuklash |
| **Murojaatlar** · Arizalar | `/leads` | Holat, izoh, mas'ul, CSV eksport |
| **Tizim** · Interfeys matnlari | `/ui-strings` | 283 kalit × 3 til, "tarjimasi yo'q" filtri |
| Foydalanuvchilar · Sozlamalar · Audit · Xavfsizlik · Savat · Parol | `/users`, `/settings`, `/audit`, `/security`, `/trash`, `/account/password` | Rollar, SEO, Telegram, harakatlar tarixi, IP bloklar, tiklash |

**Blok turlari:** hero, text, cards, cta, people, stats, features, accordion, media, table, steps, quote, gallery, file, slider, pagelist, form, tabs, programs-bachelor, programs-master.
**Matn muharriri:** `components/admin/RichTextEditor.tsx` (TipTap) — sarlavhalar, qalin/kursiv/tagiga chizilgan, havola, ro'yxatlar, iqtibos, tekislash, jadval, rasm (media kutubxonasidan), "HTML kod" rejimi. Muharrir qo'llamaydigan teglar bo'lsa matn avtomatik HTML kod rejimida ochiladi (kontent yo'qolmaydi).

### 6.3. Rollar (RBAC — `src/server/rbac.ts`)

| Rol | Huquqlar |
|---|---|
| `owner` | Hammasi |
| `admin` | Hammasi, foydalanuvchilar va xavfsizlikdan tashqari |
| `editor` | Kontent: sahifalar (e'lon ham), menyu, bosh sahifa, matnlar, yangiliklar, dasturlar, media |
| `operator` | Boshqaruv paneli + arizalar (ko'rish, holat) |

Ruxsat har doim **serverda** (xizmat qatlamida) tekshiriladi; menyuda yashirish faqat qulaylik uchun.

---

## 7. Sayt (`navdu-web`)

| Mavzu | Tafsilot |
|---|---|
| Marshrutlar | `(uz)/…` (prefikssiz), `(ru)/ru/…`, `(en)/en/…` — `[lang]` segmenti ishlatilmaydi (`?_rsc` aylanasi muammosi) |
| Sahifa turlari | bosh sahifa · `[...slug]` (kontent sahifalari, `dynamicParams` — admin'da yangi sahifa ham ochiladi) · `news`, `news/[id]` · `pages/education/[level]/[slug]` (dastur) |
| Ma'lumot qatlami | `src/lib/cms.ts` — admin API + zaxira JSON; `content.ts`, `news.ts`, `programs.ts` undan foydalanadi |
| Server marshrutlari | `route.api.ts` fayllari (faqat Node rejimida): `POST /api/revalidate`, `POST /api/apply`, `GET /uploads/[...path]` |
| SEO | `sitemap.ts`, `robots.ts`, `hreflang` (`lib/seo.ts`), canonical |
| Statik eksport | `STATIC_EXPORT=1` (cPanel zaxira varianti): server marshrutlarisiz, faqat JSON zaxirasi, forma — mailto |

---

## 8. Xavfsizlik

| Qatlam | Chora |
|---|---|
| Kirish | Parol `scrypt`, login rate-limit va akkaunt bloklash, sessiya cookie (`httpOnly`, `SameSite=Lax`, prod'da `Secure`), token bazada SHA-256 |
| So'rovlar | CSRF: Server Actions + admin API'da Origin tekshiruvi (`ADMIN_ORIGINS`), public CORS (`SITE_ORIGINS`) |
| Ommaviy POST | IDS, IP bloklar, rate-limit (`PUBLIC_GLOBAL_MAX`), honeypot, Idempotency-Key |
| Kontent | HTML sanitize (script, `on*` atributlar, `javascript:` olib tashlanadi), zod validatsiya |
| Sirlar | Telegram token `secret-box` bilan shifrlanadi (`SECRET_BOX_KEY`), interfeysda maskalanadi |
| Sarlavhalar | CSP (dev'da `'unsafe-eval'` — React uchun; prod'da yo'q), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS (`COOKIE_SECURE=1` da) |
| Kuzatuv | `audit_log` (kim, nima, oldin/keyin), `security_incidents`, Savat (yumshoq o'chirish) |

---

## 9. Muhit o'zgaruvchilari

| O'zgaruvchi | Qayerda | Vazifasi |
|---|---|---|
| `DATABASE_URL` | admin | PostgreSQL ulanishi |
| `ADMIN_ORIGINS`, `SITE_ORIGINS` | admin, web | Origin/CORS ruxsat ro'yxati |
| `SITE_ASSET_ORIGIN`, `SITE_PUBLIC_URL` | admin | Brauzer uchun sayt manzili (surat ko'rinishi, "Saytda ko'rish") |
| `SITE_INTERNAL_ORIGIN` | admin (build arg) | Konteynerlar tarmog'ida sayt (`http://web:3000`) — `/img` rewrites |
| `SITE_REVALIDATE_URL`, `REVALIDATE_SECRET` | admin + web | Keshni yangilash (ikkalasida bir xil secret) |
| `ADMIN_API_URL` | web | Admin API (`http://admin:3100`); bo'sh → JSON zaxira |
| `SECRET_BOX_KEY` | admin | Sirlarni shifrlash kaliti |
| `SESSION_COOKIE_NAME`, `COOKIE_SECURE` | admin | Sessiya cookie |
| `TRUST_PROXY`, `TRUST_PROXY_HOPS`, `TRUST_PROXY_HEADER` | admin, web | Proksi ortida haqiqiy IP |
| `UPLOAD_DIR` | admin | Yuklangan fayllar papkasi (Docker volume) |
| `SEED_SOURCE_DIR` | migrate | Seed manbasi (`navdu-web`) |
| `OWNER_LOGIN`, `OWNER_PASSWORD`, `POSTGRES_PASSWORD` | `.env` (compose) | Birinchi ishga tushirish |

Fayllar: ildizdagi `.env` (Docker Compose), `navdu-admin/.env.local`, `navdu-web/.env.local` (lokal dev), namunalar `*.env.example`.

---

## 10. Ishga tushirish va deploy

### Docker (to'liq stek)

```bash
docker compose up -d --build
```

```mermaid
flowchart LR
  db["db<br/>healthy"] --> migrate["migrate<br/>migrate → seed → owner<br/>(completed)"] --> admin["admin :3100<br/>healthcheck: content-stamp"] --> web["web :3060<br/>healthcheck: robots.txt"]
```

| Port | Servis |
|---|---|
| `127.0.0.1:3060` | Sayt |
| `127.0.0.1:3100` | Admin panel |
| ichki `5432` | PostgreSQL (tashqariga ochilmagan) |

Production'da nginx/Caddy ortida: `COOKIE_SECURE=1`, `TRUST_PROXY=1`, `ADMIN_ORIGINS`/`SITE_ORIGINS`/`SITE_ASSET_ORIGIN` haqiqiy domenlarga, barcha sirlar yangi.

### Lokal ishlab chiqish

| Qadam | Buyruq |
|---|---|
| Baza | `docker run -d --name navdu-dev-db -e POSTGRES_USER=navdu -e POSTGRES_PASSWORD=navdu -e POSTGRES_DB=navdu -p 127.0.0.1:5434:5432 postgres:16-alpine` |
| Admin | `cd navdu-admin && npm install && npm run db:migrate && npm run db:seed && npm run db:owner -- --login owner --name Administrator && npm run dev` |
| Sayt | `cd navdu-web && npm install && npx next dev -p 3060` |
| Tekshiruv | `npx tsc --noEmit`, `npx eslint` (ikkala loyihada) |

---

## 11. Papka tuzilmasi

```
NSU-project/
├── docker-compose.yml          db · migrate · admin · web
├── .env / .env.example         compose sirlari
├── ARCHITECTURE.md             shu hujjat
├── navdu-admin/
│   ├── Dockerfile              deps → tools (seed) · build → runner (standalone)
│   ├── drizzle/                SQL migratsiyalar
│   ├── docs/                   NAVDU-CONTRACT.md, API.md, DESIGN.md, UX.md, board/
│   └── src/
│       ├── app/(admin)/        ekranlar + _lib/*-actions.ts (Server Actions)
│       ├── app/api/v1/         admin/* va public/* REST
│       ├── app/login/          kirish
│       ├── components/ui/      dizayn tizimi (Button, DataTable, Dialog, Tabs …)
│       ├── components/admin/   BlockEditor, RichTextEditor, MediaPicker, ResourceForm …
│       ├── components/shell/   AdminShell, menyu (nav.ts), CommandPalette
│       ├── db/                 schema/, seed/, migrate.ts, seed-owner.ts
│       └── server/             auth/, http/, security/, services/, upload/, rbac.ts
└── navdu-web/
    ├── Dockerfile              Next.js standalone
    ├── i18n/                   tarjima jadvallari (ru, en) va glossary
    ├── public/                 img, nsu, tg (yangilik rasmlari), files (PDF), art
    ├── scripts/                i18n, programs, telegram, cpanel yordamchilari
    └── src/
        ├── app/(uz|ru|en)/     marshrutlar; api/ va uploads/ (route.api.ts)
        ├── components/         Header, Footer, Blocks, Journey (3D), News …
        ├── content/            JSON zaxira (pages, menu, telegram, programs)
        ├── lib/                cms.ts, content.ts, i18n.ts, news.ts, programs.ts, seo.ts …
        └── views/              HomePage, ContentPage, NewsPage, ProgramPage …
```

---

## 12. Ochiq masalalar

| # | Masala | Holat |
|---|---|---|
| 1 | `navdu-admin/tests/` — karvon loyihasidan qolgan testlar yangi sxemaga mos emas | Qayta yozish kerak (QA) |
| 2 | Docker'da to'liq stek (`docker compose up`) hali sinalmagan; hozir dev rejimda ishlaydi | Keyingi qadam |
| 3 | Repozitoriya ochiq va `.env` fayllari ichida — production'dan oldin barcha parol va kalitlarni almashtirish | Majburiy |
| 4 | Telegram xabarnomasi sozlanmagan (bot token, chat ID) | Admin → Sozlamalar |
| 5 | Yangiliklar ru/en tarjimasi bo'sh (o'zbekcha ko'rsatiladi) | Kontent ishi |
| 6 | `docs/AI-YORDAMCHI.md` dagi kontent savollari (talabalar soni, dasturlar soni va h.k.) | Universitet tasdig'i |
