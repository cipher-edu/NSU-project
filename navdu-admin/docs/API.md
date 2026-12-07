# Malik Karvon API — `/api/v1`

Owner: B3. Source: `src/app/api/v1/**`, logic in `src/server/services/*` (the same functions are used by Server Actions).

## Conventions

| | |
|---|---|
| Base | `/api/v1/admin/*` (session cookie `mk_admin`, B2) · `/api/v1/public/*` (site, no auth) |
| Success | `{ "data": T }` · lists `{ "data": T[], "meta": { "page", "size", "total" } }` · create → **201** |
| Error | `{ "error": { "code", "message", "fields"?, "requestId", ... } }` |
| Request id | every response has `X-Request-Id`; same value in `error.requestId` |
| Admin cache | `Cache-Control: no-store, private` |
| Public cache | `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600` + weak `ETag`; `If-None-Match` → **304** |
| Body | `Content-Type: application/json` (else 415). Admin limit 64 KB, public POST 8 KB (orders 16 KB), upload 10 MB |
| Money | integer so'm · Text `{uz,ru,en}` (uz required) · ids uuid |
| CSRF | mutating admin calls need `Origin` = admin host or `ADMIN_ORIGINS` (B2 middleware) |

### Error codes
| code | HTTP | when |
|---|---|---|
| VALIDATION | 400 | zod/body/query errors; `fields` = `{ "path.to.field": "message" }` |
| UNAUTHORIZED | 401 | no/expired session |
| FORBIDDEN | 403 | missing permission, other tenant on write, password change required (`reason`), public Origin not allowed |
| NOT_FOUND | 404 | missing, soft-deleted, or **outside tenant scope** (existence not revealed) |
| CONFLICT | 409 | stale `version` (`currentVersion` in error), unique violation |
| PAYLOAD_TOO_LARGE | 413 | body/file too big |
| UNSUPPORTED_MEDIA_TYPE | 415 | wrong content type / not an allowed image |
| RATE_LIMIT | 429 | public rate limit or blocked IP (`Retry-After`) |
| INTERNAL | 500 | unexpected; message is generic, stack only in server log |

### List query (all admin list endpoints)
`?page=1&size=20&sort=-createdAt,name&q=text&filter[status]=new,confirmed&filter[tenantId]=<uuid>&deleted=only|with`
- `size` ≤ 100 (larger is capped). `sort`: max 3, **whitelist per resource** (unknown → 400). `-` = desc.
- `q`: ILIKE over the resource's search columns (`{uz,ru,en}` searched in all languages); `%`/`_` escaped.
- `filter[x]`: whitelist per resource; comma = any of; `null` = IS NULL; booleans `true/false`.
- Tenant scope is applied by the server; a manager never sees other tenants' rows regardless of filters.

### Optimistic locking
Every editable row has `version` (int). `PATCH` body must include `"version": n` (or header `If-Match: "n"`). Mismatch → 409 `{ error: { code: "CONFLICT", currentVersion } }`. Successful writes return the row with `version + 1`.

## Admin API

### Generic CRUD resources — `/api/v1/admin/:resource`
| Method | Path | Body / notes |
|---|---|---|
| GET | `/:resource` | list query |
| POST | `/:resource` | create (201) |
| GET | `/:resource/:id` | one |
| PATCH | `/:resource/:id` | partial update + `version` |
| DELETE | `/:resource/:id[?version=n]` | soft delete → `{data: row}` with `deletedAt` |
| POST | `/:resource/:id/restore` | undo soft delete |
| POST | `/:resource/reorder` | `{ "ids": [uuid...] }` → `sortOrder = index` (resources with `sortOrder`) |

| resource | permission (rbac) | tenant | sort | filter | notes |
|---|---|---|---|---|---|
| `tenants` | tenants.* | by id | sortOrder, createdAt, updatedAt, slug, kind | kind, isActive | managers may PATCH only name/phone/telegramChatId/workingHours of own tenant |
| `media` | media.* | yes | createdAt, updatedAt, bytes | kind, folder, tenantId | POST is special (upload), see below |
| `navigation` | navigation.read / .update (all writes) | – | sortOrder, href, … | menu, parentId, isActive | `key` auto-generated if omitted |
| `faq` | faq.* | – | sortOrder, slug, … | isActive | |
| `gallery` | gallery.* | – | sortOrder, … | chapter, isActive | |
| `venues` | menu.* | yes | sortOrder, name, … | tenantId, isActive, isSample | one venue per restaurant tenant |
| `menu-categories` | menu.* | inherited from venue | sortOrder, … | tenantId, venueId, isActive, adult | `tenantId` taken from `venueId` |
| `dishes` | menu.* | inherited from category | sortOrder, price, … | tenantId, categoryId, isAvailable | |
| `shop-categories` | catalog.* | yes | sortOrder, … | tenantId, isActive | |
| `products` | catalog.* | inherited from category | sortOrder, … | tenantId, categoryId, isActive | |
| `product-variants` | catalog.* | inherited from product | sortOrder, price, sku | tenantId, productId, isActive | `sku` globally unique (409) |
| `attractions` | attractions.* | yes | sortOrder, code | tenantId, category, isActive, isTableGame | `priceKind: custom` requires `price` |
| `sets` | sets.* | optional | sortOrder, code, price | tenantId, isActive | `price: null` = operator decides |
| `tours` | tours.* | optional | sortOrder, code | tenantId, durationCat, isActive | |
| `landmarks` | tours.* | optional | sortOrder, slug | tenantId, zone, isActive | |
| `programs` | programs.* | optional | sortOrder | tenantId, kind, isActive | |
| `greenhouse-crops` | greenhouse.* | optional | sortOrder | tenantId, category, isActive | |
| `greenhouse-tours` | greenhouse.* | optional | sortOrder | tenantId, isActive | |
| `partners` | partners.* | – | sortOrder | isActive | |
| `hotels` | hotels.* | yes (tenant kind `hotel`, one hotel per tenant) | sortOrder, slug, stars, … | tenantId, isActive, isSample | `slug` unique (409); managers can't change `slug/isActive/isSample/sortOrder`; `distances: [{key,to,value,note?}]`, `routes: [{slug,code}]`, `youtubeId`, `checkInTime/checkOutTime` (`HH:MM`), `stars` 1–5 or null |
| `hotel-tariffs` | hotels.* | inherited from hotel | sortOrder, code, price | tenantId, hotelId, isActive | `code` unique per hotel (409); `price` ≥ 0 or null; `priceUnit: night \| person_night`; `priceOnRequest` (default true — public `price` is then null); `capacity` 1–50 |
| `hotel-photos` | hotels.* | inherited from hotel | sortOrder | tenantId, hotelId, section, tariffId, isActive | `section: hotel \| restaurant \| tariff`; `tariffId` required for (and only for) `tariff`, must belong to the same hotel; `isDemo` |
| `hotel-faq` | hotels.* | inherited from hotel | sortOrder | tenantId, hotelId, isActive | `question`, `answer` i18n |
| `leads` | leads.* | optional | createdAt, updatedAt, status, preferredDate | status, type, tenantId, assigneeId, source | admin-created leads get `source: "admin"` |

Field schemas: `src/server/services/resources.ts` (zod, one per entity). Unknown fields are dropped; `id`, `version`, `createdAt`, `deletedAt` cannot be set. Paths/images must start with `/` or `https://`; `href` also allows `tel:`, `mailto:`, `#`.

Example:
```http
PATCH /api/v1/admin/dishes/6f1c…
Content-Type: application/json
Origin: https://admin.malikkarvon.uz

{ "version": 3, "price": 27000, "isAvailable": true }
```
```json
200 { "data": { "id": "6f1c…", "tenantId": "c375…", "categoryId": "…", "slug": "osh", "name": {"uz":"Osh","ru":"Плов","en":"Pilaf"}, "price": 27000, "isAvailable": true, "version": 4, "updatedAt": "…" } }
409 { "error": { "code": "CONFLICT", "message": "Yozuv boshqa foydalanuvchi tomonidan o'zgartirilgan", "currentVersion": 5, "requestId": "…" } }
400 { "error": { "code": "VALIDATION", "message": "Ma'lumotlar noto'g'ri", "fields": { "price": "Too small: expected number to be >=0" } } }
```

### Pages — `/api/v1/admin/pages` (pages.*)
Draft/publish model: saves create a `page_versions` snapshot (`draft`); **the site only sees the latest `published` snapshot**.
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/pages` | list query (sort slug, updatedAt, createdAt, publishedAt; filter status, tenantId) | rows include `publishedVersion`, `hasUnpublishedChanges` |
| POST | `/pages` | `{ slug:"/x", title, seo?, blocks?, tenantId? }` | status `draft` |
| GET/PATCH/DELETE | `/pages/:id` | PATCH = save draft `{ version, title?, seo?, blocks?, slug?, tenantId? }` | blocks: `[{id,type,props,hidden?}]` ≤200, ≤512 KB, unique ids. **URL allowlist** (props keys `*href/url/link`, `to`, `video` → link rule; `*src/image/img/photo/cover/logo/icon/poster/thumb/background/avatar` → image rule; other strings: no `javascript:/data:/vbscript:/file:` after removing hidden chars, no raw active HTML). On a **published** page, changing `slug`/`tenantId` needs `pages.publish` (title/SEO/blocks stay draft until publish) |
| POST | `/pages/:id/publish` | `{ version, note? }` | needs `pages.publish`; revalidates `page:<slug>` |
| POST | `/pages/:id/unpublish` | `{ version }` | needs `pages.publish`; status → draft (site 404) |
| POST | `/pages/:id/archive` | `{ version }` | needs `pages.publish` |
| GET | `/pages/:id/versions[?limit=50]` | | `[{version,status,note,createdBy,createdAt,title}]` newest first |
| GET | `/pages/:id/versions/:version` | | full snapshot |
| POST | `/pages/:id/restore-version` | `{ fromVersion, version }` | copies snapshot into a new draft |
| POST | `/pages/:id/restore` | | undo soft delete |

### Orders — `/api/v1/admin/orders` (orders.*)
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/orders` | list (sort createdAt, updatedAt, total, number, scheduledAt; filter status, type, tenantId, source, assigneeId, `deliveryStatus` (csv), `priceOnRequest` (true/false); q = number/name/phone — **phone matched by digits only**, formatting ignored) | rows: no `ip`/`userAgent`; `+ itemsSummary` ("Osh ×2, Non ×1", ≤5 + "+N"), `itemsCount`, `priceOnRequest`, `totalFinal`, `delivery` |
| POST | `/orders` | `{ customerName, customerPhone, items:[{kind,id,qty}], note?, scheduledAt?, guests?, tenantId?, meta?, delivery? }` | manual order (`source: admin`), prices from DB, 18+ and "price on request" allowed |
| GET | `/orders/:id` | | `+ items[] (each priceOnRequest), events[], allowedTransitions[]`; `ip` only for owner; `userAgent` never |
| PATCH | `/orders/:id` | `{ version, customerName?, customerPhone?, note?, scheduledAt?, guests?, assigneeId?, meta?, delivery? \| null }` | total/status not editable here; `assigneeId` must be an active user; server meta keys (`priceOnRequest`, `pendingPriceItems`, `stockReserved`, `delivery`, `source`) can't be set via `meta` |
| POST | `/orders/:id/transition` | `{ to, note?, version? }` | state machine below; **`cancelled` requires `note`** (reason) and returns reserved stock |
| POST | `/orders/:id/price` | `{ itemId, unitPrice (≥1), version }` | U1-09: price a "price on request" line; total recomputed; flag cleared when all lines priced |
| POST | `/orders/:id/delivery` | `{ status: pending\|out_for_delivery\|delivered\|failed, note?, version }` | flowers; `failed` needs `note`; audited `orders.delivery` |
| PATCH / DELETE | `/orders/bulk` | `{ items:[{id,version,...patch}] }` / `{ items:[{id,version?}] }` | all-or-nothing |
| DELETE / POST restore | `/orders/:id`, `/orders/:id/restore` | | soft delete |

**Money & stock.** Prices of dishes/variants: integer **1 … 100 000 000** — `null`/`""`/`0` → 400 "Narx majburiy" / "Narx 0 dan katta bo'lishi kerak" (never saved as 0). Variant stock (`stock` not null) is reserved **atomically** at order creation (`UPDATE … SET stock = stock - qty WHERE stock >= qty`; not enough → 400 `items.N.qty: "Omborda yetarli emas"`), marked `meta.stockReserved`, and returned when the order is cancelled. **Price on request** (admin-created set/tour with `price: null`): `priceOnRequest: true`, `totalFinal: false`, `total` = sum of priced lines only — show "narx kelishiladi", never a final 0. **Mixing:** dishes + sets of the same restaurant → one `food` order; other mixes → 400 "Bitta buyurtmada turli yo'nalishlar aralashmasin".

**Delivery (flowers, U2-06)** — stored in `orders.meta.delivery` (no migration): `{ address, recipientName?, recipientPhone?, date: "YYYY-MM-DD", timeFrom?: "HH:MM", timeTo?: "HH:MM", note?, status, statusAt? }`. Only for `type: flowers` orders.

State machine (`ORDER_TRANSITIONS`): `new → confirmed | cancelled`; `confirmed → preparing | ready | completed | cancelled`; `preparing → ready | cancelled`; `ready → completed | cancelled`; `completed`, `cancelled` terminal. Invalid → 400 with Uzbek status labels ("Yangi", "Tasdiqlangan", …) and `fields.to` listing allowed targets.

### Bulk ops & price adjust (S3-07, U2-04)
| Method | Path | Body | Notes |
|---|---|---|---|
| PATCH | `/:resource/bulk` | `{ items: [{ id, version, ...patch }] }` (1–200) | **one transaction**: any 400/403/404/409 rolls back everything; errors point at `items.N.*`. Category move = `{ id, version, categoryId }` |
| DELETE | `/:resource/bulk` | `{ items: [{ id, version? }] \| ["id", …] }` | soft delete, all-or-nothing |
| POST | `/:resource/adjust-prices` (`dishes`, `product-variants`) | `{ ids[], percent (-90…500, ≠0), roundTo? 1\|100\|500\|1000 (default 100), preview? }` | `{ preview, items:[{id, oldPrice, newPrice}] }`; one transaction |

**Tenant kind (S3-02/03):** `menu` resources (venues, menu-categories, dishes) only in `restaurant` tenants, `hotels` (hotels, hotel-tariffs, hotel-photos, hotel-faq) in `hotel`, `catalog` in `flower_shop`, `attractions` in `vr_zone`, `greenhouse` in `greenhouse` (create and update; tenant-less global rows OK). Scoped users → 403, owner/admin → 400. Managers can't change venue `slug/isActive/isSample/sortOrder`, nor tenant structure fields (`slug, kind, isActive, isSample, sortOrder, telegramChatId` need `tenants.manage`).

### Media — `/api/v1/admin/media` (media.*)
- `POST` **multipart/form-data**: `file` (required) + `tenantId?`, `folder?`, `alt.uz|alt.ru|alt.en?`, `credit?`, `license?`, `tags?` (comma-separated).
  - Type by **magic bytes** only: JPEG, PNG, WebP, AVIF (SVG/GIF/HTML rejected → 415). ≤10 MB, bigger → **413** `PAYLOAD_TOO_LARGE`.
  - Image paths elsewhere (`image`, `photo`, `ogImage`, block image props): `/…` or `https://` from `malikkarvon.uz`, `www.malikkarvon.uz` + `IMAGE_HOSTS` env (comma-separated). Links: `/…` (not `//`, no `\`), `http(s)://`, `tel:`, `mailto:`, `#anchor`.
  - Stored outside `public/`: `UPLOAD_DIR` (default `./uploads`)`/YYYY/MM/<uuid>.<ext>`; `path` = `/uploads/YYYY/MM/<uuid>.<ext>`.
  - sharp (present via Next) re-encodes (EXIF stripped, orientation applied), fills `width/height`, writes `-thumb.webp` (480 px). Response adds `thumbPath`, `processed`.
- `POST` JSON `{ path:"/images/...", ... }`: register an existing site image.
- `GET/PATCH/DELETE /media/:id`, `POST /media/:id/restore` — metadata.
- Files: `GET /api/v1/public/files/YYYY/MM/<uuid>[-thumb].<ext>` (immutable cache, `nosniff`, sandbox CSP). **Rewrite needed**: `/uploads/:path*` → `/api/v1/public/files/:path*` (next.config / Caddy).

### Settings — `/api/v1/admin/settings`
| Method | Path | Notes |
|---|---|---|
| GET | `/settings[?tenantId=<uuid>|null]` | scoped users see only their tenants' settings; every key filtered by its own read permission |
| GET | `/settings/:key[?tenantId=]` | |
| PUT | `/settings/:key` | `{ value, version (required if exists), tenantId? }` → upsert |

Keys and schemas (`SETTING_SCHEMAS`): `site.info` (`url` https only), `site.contact` (`phones` 9–15 digits, `telegram` `@user`/`https://t.me/user`, `instagram` `@user`/`https://instagram.com/user`), `site.seo`, `site.marquee` (settings.update; global only) · `vr.pricing` `{sessionPrice, kidsEntryPrice, tableGameCodes}` (attractions.update; global or a `vr_zone` tenant) · `greenhouse.products`, `greenhouse.slogan` (greenhouse.update; global or a `greenhouse` tenant). Wrong tenant kind → 400 (scoped user → 403).

### System
| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/me` | session | `{ id, login, role, tenantIds, scope, permissions[] }` |
| GET | `/stats[?from&to]` | dashboard.read | `orders: { count, total, newCount, cancelledCount, revenueCompleted, byStatus[], byType[], byDay[], byTenant[{tenantId,name,kind,count,total,revenueCompleted}] }` — **cancelled excluded** from count/total/byType/byDay/byTenant (only in byStatus + cancelledCount); leads by status; 10 recent; tenant-scoped; default 30 days |
| GET | `/users`, `/users/:id` | users.read | sort name, login, createdAt, lastLoginAt, role; filter role, status; q = name/login/email/phone digits. Rows include `phone`. No password hash; `tenantIds[]` |
| POST | `/users` | users.create (owner) | `{ name, login (a-z0-9._-, 3–40, lowercased), email?, phone? (9–15 digits), role, tenantIds?, password, mustChangePassword? (default true) }`; manager needs ≥1 tenant; password policy (B2); audited |
| PATCH | `/users/:id` | users.update (owner) | `{ name?, email?, phone? \| null, role?, status: active\|disabled?, tenantIds?, updatedAt? (lock) }`; can't demote/disable yourself or the last active owner; role/tenant change or disable → that user's sessions revoked; audited |
| GET | `/audit-log` | audit.read | sort at, action, entity; filter entity, entityId, actorId, action, tenantId (`null` → IS NULL) |
| GET | `/security-incidents` | security.read | sort at, ip, kind; filter ip, kind, blocked (`true`/`false` only) |
| GET | `/ip-blocks[?all=1]` | security.read | active blocks by default |
| POST | `/ip-blocks` | security.update | `{ ip, minutes (1…525600), reason }` create/extend; IPv4/IPv6 validated (`node:net`) and normalized; CIDR → 400 until B2 adds range matching |
| GET / DELETE | `/security/login-limits` | security.read / .update | list active login limits `[{scope, ip, login, retryAfterMs}]`; DELETE `{ ip?, login? }` clears (both empty → all), audited |
| GET/DELETE | `/ip-blocks/:ip` | security.read / .update | DELETE = unblock |

## Public API (site)
CORS: only `SITE_ORIGINS` / `NEXT_PUBLIC_SITE_URL` / malikkarvon.uz (+ localhost:3000 in dev); `OPTIONS` preflight supported; no credentials. Only active, non-deleted rows; internal fields (`version`, `deletedAt`, timestamps, `isActive`, `sortOrder`, `ip`, `userAgent`, `telegramChatId`, `tenantId`, `venueId`, `categoryId`, `productId`, `isSample`, …) removed. Errors are `no-store`; validation messages are Uzbek (zod `uz` locale + custom map). `Vary` is never duplicated.

| Method | Path | Notes |
|---|---|---|
| GET | `/public/menus[?venue=slug]` | venues (`isSample`, `orderable` = not sample) → categories (`adult` flag) → dishes (`isAvailable`, `orderable` = available && not sample venue && not 18+) |
| GET | `/public/catalog` | shop categories → products (only with an active variant; `position` = global shop order for a flat list) → variants (`inStock`, no stock numbers) |
| GET | `/public/vr` | `{ pricing, attractions[] }` — active VR tenants only; `pricing` = the VR tenant's row (fallback global) = **exactly what orders charge**; each attraction `price`, `orderable` |
| GET | `/public/pages` | published pages `[{slug,title,publishedAt}]` (pages of inactive/deleted tenants hidden, also by slug → 404) |
| GET | `/public/pages?slug=/taomlar` | latest published snapshot `{slug,title,seo,blocks,publishedAt,version}` (hidden blocks removed); 404 if not published |
| GET | `/public/navigation[?menu=main|footer]` | tree `[{label,href,description,photo,children[]}]` |
| GET | `/public/gallery[?chapter=]` | photos; unknown chapter → 400 |
| GET | `/public/lists/:name` | `faq`, `sets`, `tours`, `landmarks`, `programs`, `greenhouse-crops`, `greenhouse-tours`, `partners` — rows of inactive/deleted tenants hidden |
| GET | `/public/hotels` | active hotels of active `hotel` tenants, by `sortOrder` — array of the hotel object below |
| GET | `/public/hotels?slug=shahar` | one hotel object; unknown/inactive → 404 |
| GET | `/public/settings` | global public settings by key |
| GET | `/public/files/...` | uploaded files |

### GET `/api/v1/public/hotels`
i18n fields are `{uz,ru,en}`. Only active tariffs/photos/FAQ. `price` is `null` whenever `priceOnRequest` is true (the stored number is never leaked).
```json
{ "slug": "shahar", "name": {…}, "area": {…}, "kind": {…}, "badge": {…}, "lead": {…}, "about": {…},
  "amenities": [{…}], "suits": [{…}], "hero": { "src": "/images/…", "alt": {…} }, "youtubeId": null,
  "phone": null, "stars": null, "checkInTime": null, "checkOutTime": null, "isSample": false,
  "restaurant": { "title": {…}, "text": {…}, "points": [{…}], "photos": [Photo] },
  "location": { "place": {…}, "address": {…}, "distances": [{ "key": "airport", "to": {…}, "value": {…}, "note": {…} }], "lat": 0, "lng": 0, "approx": true },
  "routes": [{ "slug": "m1-samarqand", "code": "M1" }],
  "photos": [Photo],
  "tariffs": [{ "code": "standard", "name": {…}, "description": {…}, "includes": [{…}], "capacity": 2, "areaM2": null,
                "price": null, "priceUnit": "night", "priceOnRequest": true,
                "image": "/images/…", "imageAlt": {…}, "imagePosition": null, "photos": [Photo] }],
  "faq": [{ "question": {…}, "answer": {…} }] }
```
`Photo = { src, width, height, alt, label, isDemo }`. `hero` is `null` without an image; `note` in distances is optional. Cache tags: `hotels` (list), `hotel:<slug>` (detail).

### POST `/api/v1/public/orders`
Pipeline: Origin allowlist (403 + incident) → blocked IP (429) → per-IP limit 5/min + "global budget full?" check (429, does not count) → size (413 + incident) → IDS (400 generic + incident; repeated → IP blocked by B2) → zod → `countAccepted` (only well-formed requests spend the hourly global budget, `PUBLIC_GLOBAL_MAX`, default 300/h per bucket).
```json
{ "name": "Ali", "phone": "+998 90 123 45 67", "note": "Achchiq bo'lmasin",
  "items": [ { "kind": "dish", "id": "6f1c…", "qty": 2 } ],
  "scheduledAt": "2026-12-06T19:00:00+05:00", "guests": 4, "website": "",
  "delivery": { "address": "Toshkent, …", "date": "2026-12-07", "timeFrom": "10:00", "timeTo": "12:00", "recipientName": "Dilnoza", "recipientPhone": "+998 90 000 00 00" } }
```
`phone`: 9–15 digits (spaces, `()`, `-`, leading `+` allowed). `delivery` only with flower variants (otherwise 400).
`kind`: `dish | variant | set | attraction | tour`. Server rules: prices from DB (client `total`/`price` ignored); items must exist, be active/available up the chain (dish → category → venue → tenant), belong to **one tenant** and one type (dishes + sets of the same restaurant are allowed together); 18+ menu items and price-on-request (sets/tours with `price: null`) rejected (use a lead); variant stock reserved atomically (oversell → 400); duplicates merged; qty 1–100; ≤50 lines. VR attraction price from `vr.pricing` by `priceKind`.
```json
201 { "data": { "number": "MK-2026-000123", "status": "new", "total": 50000,
  "items": [ { "name": {"uz":"Osh","ru":"","en":""}, "quantity": 2, "unitPrice": 25000, "lineTotal": 50000 } ] } }
400 { "error": { "code": "VALIDATION", "message": "Savatda xatolik bor", "fields": { "items.0": "Mahsulot hozir mavjud emas" } } }
```
Telegram: tenant `telegramChatId` (fallback `TELEGRAM_CHAT_ID`), fire-and-forget.

### POST `/api/v1/public/leads`
```json
{ "name": "Ali", "phone": "+998901234567", "packageId": "m1-samarqand", "setId": "C",
  "masterclass": "non-yopish", "date": "2026-12-20", "guests": 6, "message": "...", "type": "tour", "website": "" }
```
All optional except name/phone. `packageId` → tour by slug, `setId` → set by code, `masterclass` → program by slug — **linked only if active and the tenant is active** (otherwise kept as text in `meta`). Same phone + same request (type, packageId, setId, masterclass) within 10 min → `201 { duplicate: true }` without a new row. Honeypot `website` filled → fake 201. Admin lead list/get add `tour`, `set`, `program` `{ code, title }`; no `ip`/`userAgent` in lists (owner sees `ip` on the detail).
```json
201 { "data": { "id": "…", "status": "new" } }
```
**Hotel bookings** (lead `type: "hotel"`, tenant = the hotel's tenant, Telegram to that tenant's chat). Preferred, structured payload:
```json
{ "name": "Ali", "phone": "+998901234567", "hotel": "shahar", "tariff": "standard",
  "checkIn": "2026-12-20", "checkOut": "2026-12-22", "guests": 2, "message": "...", "website": "" }
201 { "data": { "id": "…", "status": "new", "number": "BR-2026-000007" } }
```
`hotel` = hotel slug, `tariff` = tariff code (optional), dates `YYYY-MM-DD`. Backward compatible: the current site payload (`message` starting with `MEHMONXONA BRONI: <name> (<area>)` + lines `Kirish: DD.MM.YYYY`, `Chiqish: …`, `Tarif: …`) is parsed into the same fields. Validation applies **only to bookings**: `checkIn` not in the past (today in Asia/Tashkent is OK), `checkOut` strictly after `checkIn`, `guests` 1–20 → `400 VALIDATION` with `fields.checkIn / checkOut / guests` (legacy payload: check-in error under `fields.date`). Unknown/inactive hotel or tariff → the lead is still accepted, text kept in `meta`, no tenant. `number` (`BR-YYYY-NNNNNN`) is a short human reference to show the guest and is searchable in admin; other lead types have no `number`. Dedupe key for bookings = phone + hotel + tariff + checkIn + checkOut + guests (10 min) — a different tariff or different dates is a new booking; other lead types unchanged.

Admin `leads`: new fields `hotelId`, `tariffId`, `checkIn`, `checkOut` (same date rules on create/update, past dates allowed for staff; `tariffId` must belong to `hotelId`), read-only `bookingNumber`; DTO adds `hotel {slug,name}`, `tariff {code,name}`, `nights`; filters `filter[type]=hotel`, `filter[hotelId]`, `filter[tariffId]`, `filter[checkInFrom]`, `filter[checkInTo]`; `q` also searches `bookingNumber`. Managers of a hotel tenant see only their hotel's bookings.

**Availability (0004):** if the hotel is matched and any night `checkIn ≤ night < checkOut` (no checkOut → just checkIn) is unavailable → `409 { "error": { "code": "unavailable", "message": "...", "fields": { "checkIn": "..." }, "dates": ["YYYY-MM-DD", ...] } }`. With a tariff: closures + room count; without a tariff: whole-hotel closures only. Every new lead (site or admin-created) sends Telegram to the tenant chat (fallback `TELEGRAM_CHAT_ID`): BR number, hotel, tariff, check-in/out, nights, guests, name, phone, note.

### GET `/api/v1/public/hotels/availability?slug=&from=YYYY-MM-DD&to=YYYY-MM-DD`
`from..to` inclusive, ≤120 days, `to ≥ from` (else 400 `fields.from|to`); unknown/inactive hotel → 404. Cache 30 s. Active tariffs only.
```json
200 { "data": { "slug": "shahar", "tariffs": [ { "code": "standart", "unavailable": ["2026-12-31", "2027-01-01"] } ] } }
```
A night is unavailable when a closure covers it (`hotel_closures`, tariff or whole hotel, both dates inclusive) or `roomsCount` is set and confirmed bookings covering the night ≥ `roomsCount`. Confirmed = lead `type=hotel`, `status = "done"` (BookingsTab: “Bron tasdiqlandi”); `new`/`in_progress`/`cancelled`/`spam` never hold a room.

### GET `/api/v1/public/reviews?kind=hotel|venue|park&slug=<slug>`
Approved only, newest first, ≤30 items; `count`/`avg` over all approved (avg 1 decimal, null when 0).
```json
200 { "data": { "kind": "hotel", "slug": "shahar", "count": 12, "avg": 4.6,
  "items": [ { "id": "…", "name": "Nodira", "rating": 5, "text": "…", "lang": "uz", "reply": "Rahmat!" | null, "createdAt": "2026-12-06T10:00:00.000Z" } ] } }
```
### POST `/api/v1/public/reviews`
```json
{ "kind": "hotel", "slug": "shahar", "name": "Nodira", "rating": 5, "text": "≤1000", "lang": "uz|ru|en (optional)", "website": "" }
201 { "data": { "id": "…", "status": "pending" } }
```
Same pipeline as leads (Origin, IP block, 5/min/IP, IDS, zod → 400 `fields`). Unknown/inactive hotel/venue → 400 `fields.slug`; `park` accepts any slug. Always `pending`; name/text sanitized; only `sha256(IP_HASH_SALT:ip)` stored. Honeypot → fake 201 `{id:null}`; same visitor+target within 10 min → `201 { duplicate: true }`. Telegram notify to the target tenant chat.

### GET `/api/v1/public/offers`
Active, not deleted, `startsAt ≤ now < endsAt` (nulls = open), tenant active; sorted by `sortOrder`.
```json
200 { "data": [ { "slug": "yangi-yil", "title": {"uz":"…","ru":"…","en":"…"}, "description": I18n|null, "image": "/uploads/…"|null,
  "ctaLabel": I18n|null, "ctaHref": "/#bron"|null, "price": 450000|null, "priceNote": I18n|null,
  "startsAt": "ISO"|null, "endsAt": "ISO"|null } ] }
```
### GET `/api/v1/public/vr-tour`
VR sayohat (/vr-surat). Active, not deleted scenes, sorted by `sortOrder`; hotspots pointing to inactive/deleted scenes are dropped. Tag `vr-tour`.
```json
200 { "data": { "scenes": [ { "slug": "lux-xona", "title": I18n, "image": "/uploads/…pano.webp", "preview": "…"|null, "thumb": "…"|null,
  "hfov": 180 /* 60–360 */, "yawStart": 0 /* -360…360 */,
  "hotspots": [ { "toSlug": "lobbi", "yaw": 90, "pitch": 0, "label": I18n|null } ] } ] } }
```
### GET `/api/v1/public/content-stamp`
`Cache-Control: no-store`. `200 { "data": { "stamp": "2026-12-06T15:04:05.123Z" } }` — max `updated_at` over tenants, settings, navigation, pages (+ published `page_versions.created_at`), faq, gallery, venues/menu, shop, attractions, sets, tours, landmarks, programs, greenhouse, partners, hotels/tariffs/photos/faq/closures, offers, vr_scenes, reviews (non-pending). Poll it; rebuild/revalidate when it changes.

### Settings (public): `season.countdown`, `season.snow`
`GET /public/settings` now also returns `"season.countdown": { "enabled": true, "target": "2027-01-01T00:00" /* Asia/Tashkent */, "label": {"uz":"Yangi yilgacha","ru":"До Нового года","en":"Until New Year"}, "href": "/#bron" }` and `"season.snow": { "enabled": true }` (tag `settings`).

### Savdo va bron — settings key `commerce`
`GET /public/settings` (now `Cache-Control: public, max-age=0, s-maxage=0` + ETag — read it live from the browser) returns `"commerce": { "hotels": false, "restaurants": false, "flowers": false, "vr": false, "park": false }`. Missing key = all closed. Seed inserts all-false only if absent (never overwrites). Admin: Sozlamalar → "Savdo va bron" (owner/admin, `settings.update`, audited, tag `settings`); dashboard shows badges.
Closed section → `403 { "error": { "code": "closed", "message": "Tez kunda", "section": "restaurants" } }` (site shows "Tez kunda"):
- `POST /public/orders`: section by item tenant kind — restaurant→`restaurants`, flower_shop→`flowers`, vr_zone→`vr`, other/no tenant→`park` (sets, tours).
- `POST /public/leads`: `hotel`→`hotels`; `tour`, `set`, `masterclass`, `event`→`park`; `contact`, `other` → always open (aloqa / savol).

### Admin additions (0004)
- CRUD `/api/v1/admin/hotel-closures` (hotels.*; `{ hotelId, tariffId|null, dateFrom, dateTo, reason? }`, filters `hotelId`, `tariffId`, `from`, `to`), `/admin/reviews` (reviews.read/update/delete; PATCH `{ version, status?, reply? }`, no create; filters `status`, `targetKind`, `targetSlug`, `rating`), `/admin/offers` (offers.*; `startsAt`/`endsAt` accept `YYYY-MM-DDTHH:mm` Tashkent or ISO; reorder). All soft-delete → Savat, audited, versioned. Tariffs: `roomsCount` (int ≥0 | null).
- `POST /api/v1/admin/telegram-test` `{ tenantId?: uuid|null }` → `{ data: { sent, target: "tenant"|"default"|"none", botConfigured } }`; owner/admin (`tenants.manage`), 3/min per user, audited `telegram.test`.
- RBAC: `reviews` (owner, admin, manager — own tenant), `offers` (owner, admin, editor).

### Admin additions (0006 VR tour)
- CRUD `/api/v1/admin/vr-scenes` (`vrTour.*` — owner, admin, editor): `{ slug, title: I18n, image: path, preview?, thumb?, hfov?: int 60–360 (180), yawStart?: int -360…360 (0), hotspots?: [{ toSlug, yaw, pitch?, label?: I18n }] (≤30), sortOrder?, isActive? }`. `toSlug` must be another existing (not deleted) scene → else 400 `fields["hotspots.<i>.toSlug"]`. Slug unique among non-deleted. Reorder, soft delete → Savat, audited `vr_scenes.*`, versioned, tag `vr-tour`. Admin screen: Kontent → "VR sayohat" (`/vr-tour`).
- Seed: `../karvon/web-v2/src/data/vr-tour.ts` (if present) — inserts only slugs not yet in `vr_scenes` (soft-deleted count as present); never updates existing rows.

## Site cache revalidation
After every committed write that changes public data the backend calls the site (fire-and-forget, 3 s timeout, skipped when env is empty): `POST $SITE_REVALIDATE_URL`, header `x-revalidate-secret: $REVALIDATE_SECRET`, body `{ "tags": [...] }`.
Tags: `menu:<venue slug>` (venues, menu categories, dishes — incl. reorder, bulk, adjust-prices), `shop` (shop categories, products, variants), `vr` (attractions, `vr.pricing`), `sets`, `tours` (tours, landmarks), `gallery`, `nav`, `faq`, `page:<slug>` (publish/unpublish/archive; live slug change → old + new), `settings` (site.*, greenhouse.*), `hotels` + `hotel:<slug>` (hotels, hotel tariffs, photos, FAQ — incl. reorder/bulk/restore; slug change → old + new). `availability:<hotel slug>` (closures, tariffs, hotel lead changes), `reviews` + `reviews:<kind>:<slug>` (moderation), `offers`, `vr-tour` (vr_scenes). Tenant changes → `shop, vr, sets, tours, menu, hotels`. Helper: `revalidateSite(tags)` in `src/server/services/revalidate.ts`.

## Server Actions (D2)
```ts
import { currentActor, faqService, ordersService, pagesService, uploadMedia } from "@/server/services";
import { parseListQuery } from "@/server/http";

const actor = await currentActor();                       // AuthError 401/403
const q = parseListQuery(searchParams, { sortable: faqService.sortable, filterable: faqService.filterable, defaultSort: faqService.defaultSort });
const { data, meta } = await faqService.list(actor, q);
await faqService.create(actor, input);                    // ValidationError { fields }
await faqService.update(actor, id, { ...patch, version }); // ConflictError { details.currentVersion }
await faqService.remove(actor, id); await faqService.restore(actor, id); await faqService.reorder?.(actor, ids);
await ordersService.transition(actor, id, { to, note });
await pagesService.saveDraft(actor, id, { version, blocks }); await pagesService.publish(actor, id, { version });
await pagesService.listVersions(actor, id); await pagesService.restoreVersion(actor, id, { fromVersion, version });
await statsService.dashboard(actor, { from, to });
await uploadMedia(actor, formData);
// fix round 2
await faqService.bulkUpdate(actor, [{ id, version, ...patch }]);   // all-or-nothing (S3-07)
await faqService.bulkRemove?.(actor, [{ id, version }]);
await ordersService.setItemPrice(actor, id, { itemId, unitPrice, version });      // U1-09
await ordersService.setDeliveryStatus(actor, id, { status, note?, version });     // U2-06
await ordersService.transition(actor, id, { to: "cancelled", note: "sabab" });   // note required for cancel
await adjustDishPrices(actor, { ids, percent, roundTo?, preview? }); await adjustVariantPrices(actor, {...});
await usersWriteService.create(actor, { name, login, email?, role, tenantIds?, password });  // U1-03
await usersWriteService.update(actor, id, { role?, status?, tenantIds?, name?, email? }); await usersWriteService.disable(actor, id);
loginLimitsService.list(actor); await loginLimitsService.clear(actor, { ip?, login? });
```
Errors: `AppError` subclasses (`code`, `message`, `fields`, `details`) from `@/server/http/errors`; B2's `AuthError` (`code`, `reason`). Map with `toErrorResponse` or read `code`/`fields` directly.

## Onboarding — yangi bo'lim (B4)
Ruxsat: `tenants.manage` (owner/admin). Xizmat: `onboardingService` (`src/server/services/onboarding.ts`), Server Actions: `(admin)/_lib/onboarding-actions.ts`.
- `POST /api/v1/admin/onboarding` → 201. Bitta tranzaksiya: tenant + profil (restaurant → venue; vr_zone → tenant `vr.pricing`) + boshlang'ich kategoriyalar (restaurant → menu, flower_shop → shop) + menejer(lar). Xato bo'lsa hammasi bekor.
  Body: `{ kind, slug, name:{uz,ru,en}, phone?, telegramChatId?, workingHours?: {note}, isActive?, venueType? (restaurant uchun majburiy), description?, cover?, vrPricing?: {sessionPrice, kidsEntryPrice}, categories?: I18n[], managers: [{ login, name, email?, password? }] (1–10) }`.
  Javob: `{ tenantId, slug, kind, venueId, categoryIds, managers: [{ id, login, name, email, password? }] }` — `password` faqat generatsiya qilinganda va **faqat shu javobda**; audit/logga yozilmaydi (auditda `generated: true|false`). Menejerlar: role `manager`, `mustChangePassword=true`, `user_tenants` ga bog'langan. Field xatolari: `managers.<i>.login|password|email`, `slug`, `venueType`.
- `PATCH /api/v1/admin/onboarding/:tenantId` `{ isActive }` — Faollik (nofaol bo'lim saytda ko'rinmaydi).
- `GET /api/v1/admin/onboarding/:tenantId/managers` — bo'lim menejerlari (hashsiz).
- `POST /api/v1/admin/onboarding/:tenantId/managers` `{ login, name, email?, password? }` → 201, generatsiya bo'lsa `data.password` (bir marta).
- `POST .../managers/:userId/reset-password` `{ password? }` → `{ id, login, password? }`; sessiyalar bekor, `mustChangePassword`.
- `PATCH .../managers/:userId` `{ active }` — bloklash/faollashtirish (bloklashda sessiyalar bekor).
- `DELETE .../managers/:userId` — bo'limdan olib tashlash; yagona bo'limi bo'lsa akkaunt **bloklanadi** (o'chirilmaydi). Faqat `role=manager` va shu bo'limga bog'langan foydalanuvchilar (aks holda 404).

## Savat — o'chirilganlar (B4)
Xizmat: `trashService` (`src/server/services/trash.ts`), Server Actions: `(admin)/_lib/trash-actions.ts`. Hech qanday biznes jadvalda hard DELETE yo'q (test: `tests/integration/trash.test.ts`).
- `GET /api/v1/admin/trash?page&size&type=dishes,products&tenantId&from&to&q` → `{ data: [{ type, typeLabel, id, name, tenantId, tenantName, deletedAt, deletedBy:{id,login,name}|null, parent:{type,typeLabel,id,name,deleted}|null, canRestore }], meta }`. Turlar: tenants, venues, menu_categories, dishes, shop_categories, products, product_variants, attractions, sets, tours, landmarks, programs, greenhouse_crops, greenhouse_tours, pages, media, orders, leads, navigation, faq, gallery, partners, hotels, hotel_tariffs, hotel_photos, hotel_faq (ota zanjiri: tarif/surat/savol → mehmonxona → bo'lim). Har tur `<resource>.read` bilan; tenant scope (menejer — faqat o'z bo'limi). "Kim o'chirdi" — `audit_log` dagi oxirgi `<type>.delete`.
- `POST /api/v1/admin/trash/restore` `{ type, id, withParents? }` → `{ type, id, restoredParents }`. Ota yozuv (taom → kategoriya → oshxona → bo'lim) o'chirilgan bo'lsa va `withParents` yo'q → **409** `error.reason="PARENT_DELETED"`, `error.parents=[{type,typeLabel,id,name}]`. Ruxsat — xizmatning `.restore()` (`<resource>.delete`).
- `POST /api/v1/admin/trash/restore-bulk` `{ items:[{type,id}], withParents? }` → `{ restored, failed, results[] }` (otalar avval; har yozuv alohida tranzaksiya).

## Instagram reels (0005)

`GET /api/v1/public/instagram` → `{ data: { profileUrl, items: [{ id, permalink, shortcode, thumbnail|null, caption|null, timestamp|null }] } }` — ko'rinadiganlar, max 24, `sort_order` so'ng yangi birinchi. Cache: max-age 60, s-maxage 120. `auto_fetch` yoqilgan va kesh 30 daqiqadan eski bo'lsa, so'rov fonda Graph API (`graph.instagram.com/me/media`, faqat REELS/VIDEO) sinxronini boshlaydi; muqova rasmlari UPLOAD_DIR ga yuklanadi (`/uploads/...`). Token (Instagram Login, long-lived) `instagram_account.token_enc` da AES-256-GCM (`INSTAGRAM_TOKEN_KEY` env) bilan saqlanadi, <10 kun qolganda `refresh_access_token` bilan yangilanadi, hech qachon qaytarilmaydi. Admin: `/instagram` (token — faqat owner; havolalar/yashirish — gallery.update).
