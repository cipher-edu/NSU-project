# Sayt (web-v2) ↔ backend (karvon-admin) integratsiyasi

Sayt repozitoriyasi: `/Users/oybek/Desktop/karvon` (Next.js loyiha `web-v2/`), branch **`feat/admin-integration`** (main ga tegmang, commit qilmang — direktor qiladi).
Backend: `http://localhost:3100` (lokal ish nusxasi), ommaviy API `/api/v1/public/*` (docs/API.md). CORS: `SITE_ORIGINS` (localhost:3000 bor).

## Arxitektura qarori
- Production: VPS, sayt **Node server rejimida** (statik eksport emas). Ma'lumotlar server tomonda olinadi: `fetch(ADMIN_API_URL + "/api/v1/public/...", { next: { revalidate: 60, tags: ["menu:zarafshan"] } })`.
- **Fallback majburiy:** API ishlamasa yoki `ADMIN_API_URL` bo'sh bo'lsa — hozirgi `src/data/*.ts` fayllari ishlatiladi. Shunda `STATIC_EXPORT=1` build ham, API'siz dev ham buzilmaydi.
- Barcha API chaqiruvlari bitta qatlamda: `web-v2/src/lib/cms/*` (typed, zod yoki qo'lda tekshiruv, timeout 3s, xatoda fallback + `console.warn` emas — `removeConsole` bor, stderr ga yozing).
- Admin "Nashr qilish"/saqlash → backend saytning `POST /api/revalidate` (sirli token `REVALIDATE_SECRET`, tag bo'yicha) ni chaqiradi — o'zgarish soniyalarda ko'rinadi.
- Buyurtma/ariza: brauzerdan `NEXT_PUBLIC_API_URL + /api/v1/public/orders|leads` ga (CORS). Eski `/api/lead` (Node) va `api-lead.php` saqlanadi, lekin yangi oqim backendga ketadi.
- Dizayn, CSS, komponent tuzilishi O'ZGARMAYDI — faqat ma'lumot manbasi almashadi. 1280 va 390 da avvalgidek ko'rinishi kerak.

## Env (web-v2)
`ADMIN_API_URL=http://localhost:3100` (server), `NEXT_PUBLIC_API_URL=http://localhost:3100` (brauzer), `REVALIDATE_SECRET=...` (backend bilan bir xil). `web-v2/.env.example` ga yozing (`.env.local` ni direktor yaratadi).

## Kesh teglari va `POST /api/revalidate` (W1)
Sayt `src/lib/cms/*` orqali public API'ni server tomonda `next: { revalidate: 60, tags }` bilan oladi. Admin saqlash/nashrdan keyin:
```http
POST {SAYT}/api/revalidate
x-revalidate-secret: <REVALIDATE_SECRET>
Content-Type: application/json

{ "tags": ["menu:zarafshan"] }        // yoki { "tag": "shop" }
```
`200 { ok: true, revalidated: [...] }` · sir yo'q/noto'g'ri (yoki saytda `REVALIDATE_SECRET` bo'sh) → `401` · teg formati xato / >50 ta → `400`. Statik eksportda yo'q (`src/app/api` build nusxasidan o'chiriladi).

| Teg | Qachon yuborish | Sayt so'rovi | Sahifalar |
|---|---|---|---|
| `menu:<venue-slug>` | venue, menu-categories, dishes o'zgarsa (venue slug bo'yicha) | `/public/menus?venue=<slug>` | `/taomlar/<slug>`; **avtomatik `menus` ham** |
| `menus` | venue qo'shilsa/o'chirilsa, tartib | `/public/menus` | `/taomlar`, oshxona almashtirgichi, generateStaticParams |
| `shop` | shop-categories, products, product-variants | `/public/catalog` | `/gullar` |
| `vr` | attractions, `vr.pricing` | `/public/vr` | `/vr-zona` |
| `sets` | sets | `/public/lists/sets` | layout (setlar: `/taomlar#setlar`, marshrut sahifalari, LeadForm) |
| `tours` | tours | `/public/lists/tours` | layout (`/sayohatlar`, `/sayohatlar/<slug>`, bosh sahifa, xarita, LeadForm, sitemap) |
| `gallery` | gallery | `/public/gallery` | `/galereya` |
| `nav` | navigation (main + footer) | `/public/navigation?menu=main|footer` | layout: Navbar menyu daraxti, Footer havolalari |
| `faq` | faq | `/public/lists/faq` | layout (`/savollar`, bosh sahifa FAQ) |
| `hotels` | hotel qo'shilsa/o'chirilsa/tartib, hamda har qanday hotel/tarif/surat/savol o'zgarishida | `/public/hotels` | `/mehmonxonalar`, generateStaticParams, sitemap |
| `hotel:<slug>` | hotels, hotel-tariffs, hotel-photos, hotel-faq o'zgarsa (hotel slug bo'yicha) | `/public/hotels?slug=<slug>` | `/mehmonxonalar/<slug>` |
| `availability:<slug>` | yopiq sanalar, tarif xonalar soni, bron holati | `/public/hotels/availability?slug=` | bron kalendari |
| `reviews`, `reviews:<kind>:<slug>` | fikr tasdiqlansa/rad/javob/o'chirilsa | `/public/reviews?kind=&slug=` | mehmonxona/oshxona/bog' sahifalari |
| `offers` | takliflar | `/public/offers` | bosh sahifa takliflar bloki |
| `page:<slug>` | pages nashr/arxiv (masalan `page:/taomlar`) | `/public/pages?slug=<slug>` | W3 sahifa bloklari |

Fallback: `ADMIN_API_URL` bo'sh, 3 s timeout, HTTP xato yoki zod sxemasiga mos kelmasa → `src/data/*.ts` (stderr'ga `[cms] ...`). `menus?venue=` 404 → sahifa 404 (o'chirilgan oshxona). Bo'sh ro'yxat → static.

## Jamoa
| Kod | Vazifa | Fayllar |
|---|---|---|
| W1 | Katalog ma'lumotlari: food court (venues, menyu, taomlar), gullar, VR, setlar, marshrutlar, galereya, navigatsiya, FAQ → API + fallback; revalidate route | `web-v2/src/lib/cms/*`, `web-v2/src/app/api/revalidate/*`, sahifalardagi import almashtirish |
| W2 | Buyurtma va arizalar: taomlar savati, gullar savati, LeadForm, set/marshrut arizalari → public API; xatolar o'zbekcha; muvaffaqiyatda buyurtma raqami | savat/forma komponentlari, `web-v2/src/lib/submit*.ts` |
| W3 | Sahifa konstruktori: landing va asosiy sahifalar bo'limlari ↔ blok turlari; admin `blocks.ts` blok sxemalarini sayt komponentlariga moslash; hozirgi sayt matnidan blok seed; saytda `pages` dan render (fallback hozirgi JSX) | `web-v2/src/components/blocks/*`, `karvon-admin/src/components/admin/blocks.ts` (D2 bilan kelishib), `karvon-admin/src/db/seed/pages*.ts` |

Board: `karvon-admin/docs/board/W1.md`, `W2.md`, `W3.md`, savollar QUESTIONS.md.

## Public API maydonlari (B3, 2026-12-05)
- `/public/menus`: venue `isSample` (boolean, demo oshxona — ko'rsatiladi, buyurtma qilinmaydi) va `orderable`; taom `isAvailable`, `orderable`. Sayt `sample = venue.isSample` deb olsin (`!orderable` emas — keyinchalik "vaqtincha yopiq" ham `orderable=false` beradi).
- `/public/catalog`: kategoriya → mahsulot → variant; mahsulotda `position` (global tartib = sayt `SHOP_ITEMS` indeksi). "Hammasi" ro'yxati: barcha mahsulotlarni yassilab `position` bo'yicha saralang — static tartib bilan bir xil bo'ladi.
- `/public/pages`: nofaol/o'chirilgan tenantga tegishli sahifalar berilmaydi (404).

## Mehmonxonalar (2026-12-06)
- Ma'lumot: `GET /public/hotels` (ro'yxat) va `?slug=` (bitta); DTO — docs/API.md "GET /api/v1/public/hotels". Teglar: `hotels`, `hotel:<slug>`. Fallback: `src/data/hotels.ts`.
- `price` — `priceOnRequest=true` bo'lsa `null` ("narx so'rov bo'yicha" ko'rsatilsin); `isSample`/`isDemo` bayroqlari qaytadi.
- Bron formasi `POST /public/leads` ga tuzilgan maydonlarni yuborsin: `hotel` (slug), `tariff` (kod), `checkIn`, `checkOut` (`YYYY-MM-DD`), `guests`. Eski matnli payload ham ishlaydi, lekin tuzilgan variant ishonchli.
- Javobdagi `data.number` (`BR-2026-000007`) mijozga ko'rsatilsin; `duplicate: true` kelsa "arizangiz allaqachon qabul qilingan" deyilsin.
- Server tekshiruvi (faqat bron): kirish sanasi o'tmishda emas (Asia/Tashkent), chiqish > kirish, mehmonlar 1–20 → `400` `fields.checkIn|checkOut|guests` (eski payloadda `fields.date`). Forma shu xatolarni maydon yonida ko'rsatsin.


## Engagement (0004, 2026-12-06) — DTO: docs/API.md
- Bandlik: `GET /public/hotels/availability?slug=&from=&to=` (≤120 kun) → `{ data: { slug, tariffs: [{ code, unavailable: [YYYY-MM-DD] }] } }`. Kalendarda shu sanalarni o'chirib qo'ying. Bron `POST /public/leads` band sanaga → `409 { error: { code: "unavailable", fields: { checkIn }, dates } }` — "Bu sanalarda bo'sh xona yo'q" ni sana maydoni yonida ko'rsating.
- Fikrlar: `GET /public/reviews?kind=hotel|venue|park&slug=` → `{ data: { count, avg, items } }`; forma `POST /public/reviews` `{ kind, slug, name, rating, text, lang, website }` → 201 `pending` ("Fikringiz tekshiruvdan so'ng chiqadi").
- Takliflar: `GET /public/offers` → `Offer[]` (bo'sh bo'lsa blok ko'rinmasin). Teg `offers`.
- Mavsum: `/public/settings` → `season.countdown` (`target` Toshkent vaqti, `+05:00` qo'shib hisoblang), `season.snow`. Teg `settings`.
- Tez yangilanish: `GET /public/content-stamp` (no-store) → `{ data: { stamp } }`. Server cron har daqiqada so'raydi; `stamp` o'zgarsa revalidate qiladi.

## Instagram (galereya)
Sayt `/galereya` sahifasi `GET /api/v1/public/instagram` ni brauzerda chaqiradi (rebuild kerak emas). Env: `INSTAGRAM_TOKEN_KEY` (ixtiyoriy uzun tasodifiy satr; yo'q bo'lsa token shifrsiz saqlanadi). Migratsiya: `0005_instagram`.
