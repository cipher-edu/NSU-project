# NavDU admin panel — jamoa shartnomasi (yagona manba)

Sana: 2026-12-07. Muvofiqlashtiruvchi: bosh agent. Bu hujjatga zid ish qilmang; o'zgartirish kerak bo'lsa `docs/board/QUESTIONS.md` ga yozing.

## 0. Maqsad
`navdu-web` (Navoiy davlat universiteti sayti, Next.js 16, `../navdu-web`) uchun to'liq admin panel. Saytning **menyudan footergacha** barcha kontenti admindan boshqariladi.
Asos: `../karvon/admin` nusxasi (shu papka) — infratuzilma (auth, sessiya, RBAC, CSRF/Origin, rate-limit, IDS, audit, savat, versiyalar, media/upload, UI kit, AdminShell, CommandPalette) **saqlanadi**, park domeni (hotels, orders, shop/catalog, venues/menu, vr, vr-tour, greenhouse, sets, tours, karvon programs, partners, offers, reviews, instagram, tenants/onboarding, gallery, faq) **olib tashlanadi**.

Foydalanuvchi qarorlari:
- Yangiliklar **faqat admin** orqali (Telegram importi o'chiriladi; mavjud 107 post bazaga ko'chiriladi).
- Saytdagi ariza formasi → admin "Arizalar" + Telegram xabarnoma (bot token/chat ID sozlamalarda, bo'sh bo'lsa faqat admin).
- Hamma ish lokal; jonli serverga (nsuni.uz) tegilmaydi. `../karvon` faqat o'qiladi.

## 1. Texnologiya va muhit
- Admin: Next.js 15 (karvon versiyasi), TS strict, Drizzle, PostgreSQL 16 (Docker), zod 4, Tailwind 4. Port **3100**.
- Sayt: Next.js 16.4 (`../navdu-web`). **Diqqat:** Next 16 API'lari farq qiladi — `node_modules/next/dist/docs/` ni o'qing (ayniqsa `revalidateTag`, caching).
- Lokal baza: Docker Postgres `127.0.0.1:5434` (`postgres://navdu:navdu@127.0.0.1:5434/navdu`). Testlar uchun PGlite in-memory mumkin.
- Tenant tushunchasi **yo'q** (bitta universitet). `tenantId` ustunlari olib tashlanadi; `scopeTenant` mantig'i soddalashtiriladi.
- Tillar: `uz` (asosiy), `ru`, `en`. `I18n = {uz, ru, en}`; bo'sh ru/en → saytda uz ko'rsatiladi.

## 2. Ma'lumotlar bazasi (B1 — aniq shu nomlar)
Umumiy: `pk()` uuid, `editable` (createdAt, updatedAt, deletedAt, version) — `src/db/schema/_shared.ts` saqlanadi.

| Jadval | Ustunlar |
|---|---|
| `users`, `sessions`, `audit_log`, `security_incidents`, `ip_blocks` | karvon `auth.ts` dan (tenant bog'liqligisiz; `user_tenants` o'chadi). Rollar: `owner`, `admin`, `editor`, `operator` |
| `settings` | `key` text unique, `value` jsonb, timestamps, version (tenantsiz) |
| `media` | karvon kabi (tenantsiz) |
| `pages` | `path` text unique (`/`, `/pages/about`, `/faculties/tarix` …; regex `^/[a-z0-9/_-]*$`), `status` draft/published/archived, `draft` jsonb `Record<Lang, PageContent>`, `published` jsonb `Record<Lang, PageContent>` nullable, `sortOrder` int, `publishedAt`, `updatedBy`, editable |
| `page_versions` | `pageId`, `version`, `content` jsonb (Record<Lang, PageContent>), `status`, `note`, `createdBy`, `createdAt` |
| `navigation` | `menu` ('main'), `key` text, `parentId` self-FK cascade, `label` I18n, `href` text NULL, `external` bool, `description` I18n NULL, `photo` text NULL, `sortOrder`, `isActive`, editable. unique(menu,key) |
| `ui_strings` | `key` text PK (masalan `home.statement`), `value` I18n, `group` text (kalitning birinchi qismi: `home`, `footer`, `form` …), `updatedAt`, `version` |
| `news` | `slug` text unique (seed: telegram id, masalan `yi-44174`; yangi: `n-<yyyymmdd>-<rand>`), `channel` text (`nsu`/`yi`/`admin`), `sourceUrl` text NULL, `date` timestamptz, `title` I18n, `lead` I18n, `html` I18n, `tag` text (o'zbekcha rukn: Sport, Tabrik, E’lon, Ilm-fan, Xalqaro, Talabalar hayoti, Universitet), `tags` text[], `images` text[], `video` bool, `views` text, `minutes` int, `isPublished` bool default true, `isPinned` bool default false, editable |
| `programs` | `level` ('bachelor'/'master'), `slug` text, `code` text, `data` jsonb `Record<Lang, ProgramContent>`, `sortOrder` int, `isActive` bool, editable. unique(level, slug) |
| `leads` | `number` text unique (`AR-2026-000001`), `kind` ('admission'/'contact'), `name`, `phone`, `email` NULL, `level` text NULL, `subject` NULL, `message` text, `lang`, `sourcePath` NULL, `status` ('new','in_progress','done','rejected'), `note` text NULL, `assignedTo` uuid NULL, `ip` text NULL, `userAgent` NULL, `telegramSent` bool, editable |
| `lead_counters` | `year` int PK, `last` int |

Turlar (sayt bilan **bir xil**, `src/db/schema/types.ts` da eksport):
```ts
type Block = { type: string; id?: string; hidden?: boolean; [k: string]: unknown }; // saytdagi shakl, props tekis
type PageContent = { title: string; lead: string; date: string; tag: string; desc: string;
  nav: { title: string; items: { href: string; label: string }[] } | null; html: string; blocks?: Block[];
  seo?: { title?: string; description?: string; ogImage?: string | null; noindex?: boolean } };
type ProgramContent = { name: string; meta: string; title: string; facts: string[][]; sections: { id: string; title: string; html: string }[] };
```

### Sozlama kalitlari (`settings.key`)
```ts
"site.contact": { phone: string; tel: string; email: string; admission: string; apply: string;
  socials: { label: string; href: string }[]; newsChannels: { label: string; handle: string; url: string }[] }
"site.seo": { siteUrl: string; defaultOgImage: string | null }
"header.photos": string[]                       // top-level menyu bo'limlari suratlari (Header PHOTOS)
"home.sections": {
  hidden: string[];                             // yashiriladigan bo'limlar: universitet|vista|fakultetlar|yangiliklar|kampus|foydali|galereya|ariza|final
  university: { value: number; unit: string; label: I18n }[];      // HomePage `university`
  campus: { value: number; unit: I18n; label: I18n }[];            // src/data.ts `stats`
  useful: { href: string; img: string }[];                          // HomePage `useful`
  gallery: { img: string; title: I18n; note: I18n }[];              // src/data.ts `gallery`
  facultyImages: Record<string, string>;                            // sections.ts FACULTY_IMG
  vistaImage: string; finalImage: string; newsCount: number }
"telegram.notify": { enabled: boolean; botToken: string /* secret-box shifrlangan */; chatId: string }
```
Matnlar (home.*, footer.*, form.*, site.* …) — `ui_strings` da (sayt `i18n/units/10-ui.json` kalitlari, 283 ta).

### Seed (B1) — manba `../navdu-web` (faqat o'qish)
- Tarjima algoritmi `../navdu-web/src/lib/translate.ts` bilan **aynan bir xil**: `i18n/<lang>/*.json` jadvallari, kalit = sha1(uz matn).slice(0,12), SKIP kalitlar ro'yxati; ichki havolalar prefikssiz saqlanadi (saytning o'zi `localHref` qo'llaydi — seed `href` larni o'zgartirmaydi!).
- pages.json (104) → `pages` (draft = published, status published); menu.json → `navigation` (ru/en label/description tarjimadan); 10-ui.json + `i18n/{ru,en}` → `ui_strings`; telegram.json posts → `news` (title/lead/html faqat `uz`, ru/en bo'sh); programs/{uz,ru,en}.json → `programs` (slug bo'yicha birlashtiriladi; sortOrder = uz tartibi); `site.contact`, `header.photos`, `home.sections` — hozirgi koddagi qiymatlar (`src/lib/site.ts`, `HomePage.tsx`, `src/data.ts`, `sections.ts`, `Header.tsx`).
- Seed idempotent: mavjud yozuvni (version>1 yoki tahrirlangan) ustidan yozmaydi.
- `npm run db:owner -- --login owner --name "Administrator"` — parol konsolga chiqadi yoki `OWNER_PASSWORD` env.
- Docker ichida seed manbasi: `SEED_SOURCE_DIR` env (standart `../navdu-web`); Docker obraziga kerakli JSON'lar `seed-data/` sifatida nusxalanadi (bosh agent hal qiladi) — seed kodi faqat `SEED_SOURCE_DIR` ga tayansin.

## 3. API (B2)
Javob formati, xatolar, optimistik qulf, audit, yumshoq o'chirish — karvon qoidalari (`docs/API.md`).

### Public (sayt uchun; faqat e'lon qilingan/aktiv)
| Metod | Javob `data` |
|---|---|
| `GET /api/v1/public/site?lang=uz` | `{ menu: MenuItem[], ui: Record<string,string>, contact, seo, headerPhotos, home }` — `MenuItem = {label, href, external, desc?, children}` (saytdagi `src/lib/site.ts` shakli, faqat isActive, sortOrder bo'yicha); `ui` — tanlangan til, bo'sh bo'lsa uz; `home` — `home.sections` ning shu tilga yechilgan ko'rinishi (I18n → string) |
| `GET /api/v1/public/pages?lang=uz` | `Record<path, PageContent>` (published[lang], bo'sh maydonlar uz dan to'ldiriladi; hidden bloklar chiqarilmaydi) |
| `GET /api/v1/public/news?lang=uz` | `{ channels: [{code,name,handle}], posts: RawPost[] }` — `RawPost` = `telegram.json` posts shakli (`id`=slug, `channel`, `url`=sourceUrl??"", `date` ISO, `title`, `lead`, `tag`, `tags`, `html`, `images`, `video`, `views`, `minutes`), tartib: pinned avval, keyin date desc |
| `GET /api/v1/public/programs?lang=uz` | `{ bachelor: Program[], master: Program[] }` — `Program = {slug, code, ...ProgramContent}`, tartib: o'sha tildagi `name` bo'yicha (sayt hozirgi tartibi) |
| `GET /api/v1/public/content-stamp` | `{ stamp }` — max(updatedAt) |
| `GET /api/v1/public/files/*` | yuklangan fayllar (karvon) |
| `POST /api/v1/public/leads` | body `{kind, name, phone, email?, level?, subject?, message, lang, sourcePath?, website? (honeypot)}` → 201 `{ data: { number } }`; IDS/rate-limit/Idempotency-Key (karvon), Telegram xabarnoma (xato bo'lsa ham ariza saqlanadi) |

### Admin (`/api/v1/admin/*`, sessiya + ruxsat) va Server Actions
Generic CRUD registry (`[resource]`): `news`, `programs`, `leads`, `navigation`, `media`, `users`. Maxsus: `pages` (CRUD + `publish`, `unpublish`, `archive`, `versions`, `restore-version`), `navigation/tree` (GET daraxt, PUT butun daraxtni tartib/ota bilan saqlash), `ui-strings` (GET ro'yxat `?group=&q=`, PATCH `{key, value, version}`), `settings/[key]`, `stats`, `audit-log`, `trash`, `security-*`, `me`, `telegram-test`.
Admin ekranlari xizmatlarni **Server Actions** orqali chaqiradi (`src/app/(admin)/_lib/*-actions.ts`), REST — tashqi va testlar uchun; ikkalasi bitta `src/server/services` qatlamidan.
Har bir o'zgarishdan keyin `revalidateSite()` chaqiriladi (`SITE_REVALIDATE_URL` ga `POST {secret}`; xato bo'lsa log, amal muvaffaqiyatli).

### RBAC (`src/server/rbac.ts`)
Resurslar: `dashboard.read`, `pages.*` (+publish), `navigation.read/update`, `home.read/update`, `ui.read/update`, `news.*`, `programs.*`, `leads.read/update/delete`, `media.*`, `settings.read/update`, `users.*`, `audit.read`, `security.read/update`.
- owner — hammasi; admin — users/security dan tashqari hammasi; editor — kontent (pages, navigation, home, ui, news, programs, media), nashr qila oladi; operator — dashboard + leads.

## 4. Admin UI (D1, D2) — chap menyu
1. **Boshqaruv paneli** `/` — kartalar: sahifalar, yangiliklar, dasturlar, yangi arizalar; oxirgi arizalar; oxirgi audit; "Saytni ochish".
2. **Sayt tuzilishi**: Menyu `/navigation` (daraxt, 3 daraja, yuqori/past tugmalari yoki drag-drop, UZ/RU/EN label va tavsif, href, tashqi havola, aktiv; header bo'lim suratlari) · Bosh sahifa `/home` (bo'limlar ko'rinishi, raqamlar, kampus statistikasi, foydali kartalar, galereya, fakultet suratlari, vista/final surat + `home.*` matnlari) · Footer va aloqa `/footer` (site.contact + `footer.*` matnlari, `site.address`).
3. **Kontent**: Sahifalar `/pages` (ro'yxat: daraxt/qidiruv/holat filtri; yangi sahifa) va `/pages/[id]` (blok konstruktori — 20 tur: hero, text, cards, cta, people, stats, features, accordion, media, table, steps, quote, gallery, file, slider, pagelist, form, tabs, programs-bachelor, programs-master; til tablari UZ/RU/EN, "UZ dan tuzilmani nusxalash", sarlavha/lead/desc/tag/date/nav/html maydonlari, SEO, qoralama → e'lon, versiyalar, saytda ko'rish havolasi) · Fakultetlar `/pages?prefix=/faculties` (alohida menyu bandi) · Yangiliklar `/news` (ro'yxat, qidiruv, rukn filtri, yaratish/tahrirlash: sarlavha/lead/html I18n, rasmlar MediaPicker, sana, rukn, teglar, chop etilgan, qadalgan) · Ta'lim dasturlari `/programs` (bakalavriat/magistratura tablar, tahrirlash: kod, til tablari: name/meta/title/facts jadvali/sections html) · Media `/media`.
4. **Murojaatlar**: Arizalar `/leads` (jadval, holat filtri, kartochka: holat o'zgartirish, izoh, CSV eksport).
5. **Tizim**: Interfeys matnlari `/ui-strings` (guruh bo'yicha, qidiruv, uch til ustun, inline tahrir, bo'sh tarjimalar filtri) · Foydalanuvchilar · Sozlamalar (SEO, Telegram xabarnoma + test tugmasi) · Audit · Xavfsizlik · Savat.
Brending: "NavDU — Boshqaruv paneli", logotip `../navdu-web/public/nsu/logo.png` → `public/logo.png`. Interfeys tili o'zbekcha.
HTML maydonlari uchun oddiy, xavfsiz tahrirlagich (textarea + ko'rinish; saqlashda server tomonda sanitize — karvon `security/sanitize.ts`).
Rasm yo'llari: sayt suratlari `/img/...`, `/nsu/...` (sayt `public/`), yuklanganlar `/uploads/<fayl>` (sayt proksi qiladi). Admin preview: `SITE_ASSET_ORIGIN` + yo'l.

## 5. Sayt integratsiyasi (D2 — `../navdu-web`)
- `src/lib/cms.ts`: `ADMIN_API_URL` (server ichida, masalan `http://admin:3100`) dan fetch, `next: { tags: ["cms"], revalidate: 300 }`, 5 s timeout. **API ishlamasa yoki env bo'sh bo'lsa** — hozirgi JSON fayllar (fallback). Build Docker ichida API'siz o'tishi shart.
- `getPages/getMenu/getDict/getNews/programs` — async variantlar; view va route'lar moslashtiriladi. Admin'da yangi yaratilgan sahifa ham ochilishi uchun `dynamicParams` kerakli joylarda `true` (noma'lum yo'l → 404).
- Qattiq yozilganlar API'dan: `CONTACT`, `NEWS_CHANNELS`, Header `PHOTOS`, HomePage `university`/`useful`, `data.ts` stats/gallery, `FACULTY_IMG`, bo'limlarni yashirish.
- `POST /api/revalidate` (secret `REVALIDATE_SECRET`) → `revalidateTag("cms", ...)` (Next 16 imzosini tekshiring).
- `POST /api/apply` → serverdan admin `POST /api/v1/public/leads` ga proksi (IP `X-Forwarded-For` bilan). `ContactForm` mailto o'rniga shu (xatoda mailto zaxira sifatida qoladi).
- `GET /uploads/[...path]` → admin `/api/v1/public/files/...` proksi.
- Telegram cron/skriptlari saytdan **o'chirilmaydi**, lekin ishlatilmaydi (README izohi).

## 6. Docker (bosh agent)
`../docker-compose.yml` (univerga sayt papkasida): `db` (postgres:16-alpine, volume, port 127.0.0.1:5434), `admin` (navdu-admin/Dockerfile, 3100, migrate+seed start oldidan, uploads volume), `web` (navdu-web, 3060→3000, `ADMIN_API_URL=http://admin:3100`). `.env` namunasi `.env.example`.

## 7. Egalik (faqat o'z fayllaringiz)
| Kod | Papka/fayl |
|---|---|
| **B1** | `navdu-admin/src/db/**`, `navdu-admin/drizzle/**`, `drizzle.config.ts`, `package.json` db skriptlari |
| **B2** | `navdu-admin/src/server/**`, `navdu-admin/src/app/api/**`, `src/middleware.ts` |
| **D1** | `navdu-admin/src/components/ui/**`, `components/shell/**`, `src/styles/**`, `src/app/(admin)/**` (pages/ dan tashqari), `src/app/login/**`, `src/components/admin/**` (BlockEditor/blocks* dan tashqari), `public/**` |
| **D2** | `navdu-admin/src/app/(admin)/pages/**`, `src/components/admin/BlockEditor.tsx`, `src/components/admin/blocks*.ts`, `src/app/(admin)/_lib/pages-*.ts`, **butun `../navdu-web`** (asl JSON kontent fayllarini o'zgartirmang) |
| **QA1–3** | `navdu-admin/tests/**`, `docs/qa/**` |
| **Nazoratchi** | faqat o'qish + `docs/review/**` |
Boshqaning faylini o'zgartirish kerak bo'lsa: `docs/board/QUESTIONS.md` ga `- [ ] @B2 (D1 dan): …`. Holat: `docs/board/<KOD>.md`. Git yo'q — commit qilmang. Sirlarni faylga yozmang.
Tugatish mezoni: `npm run typecheck` va `npm run lint` (o'z qismingiz) toza, `docs/board/<KOD>.md` da hisobot.
