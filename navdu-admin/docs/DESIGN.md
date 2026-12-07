# DESIGN — Malik Karvon boshqaruv paneli (D1)

Ko'rinish uchun: `/kit` (login kerak) — barcha tokenlar va komponentlar soxta ma'lumot bilan.
Kod: tokenlar `src/styles/tokens.css`, Tailwind theme `src/app/globals.css`, komponentlar `src/components/ui/*` (`import { … } from "@/components/ui"`), qobiq `src/components/shell/*`.

## 0. Uslub yo'nalishi
- ERP zichligi (Odoo / Fiori / Linear / Stripe): tinch, zich, lekin o'qiladigan; klaviatura birinchi.
- **Egasi namunasi (TAMU LMS, lms.edsmart.uz)** asosida: qorong'i slate qobiq (#1e2228 / #2a2f37 / #353a43), ingichka ikonli rail + modul paneli, yumaloq panellar (1px och chegara, og'ir soya yo'q), panel sarlavha chizig'i (chapda nom, o'ngda kichik konturli pill-amal), pill chiplar, doska ustunlari pill sarlavha + "Qo'shish +" ghost tugma, yorug' egizak (#f3f3f2 sahifa, oq kartalar, qora qalin sarlavhalar), tepada ☀/☾ mavzu tugmasi.
- Namunadagi osmon-ko'k aksent **Malik Karvon brendiga almashtirildi**: emerald/teal (asosiy, grafik 1) + oltin (faqat urg'u, grafik 2) + slate (grafik 3).

## 1. Tokenlar
Ikki qatlam: primitiv shkalalar `--mk-emerald-*`, `--mk-gold-*`, `--mk-stone-*`, semantik ranglar → **komponentlar faqat semantik tokenlarni** (Tailwind klass) ishlatadi.

### Ranglar (Tailwind klass → token)
| Klass | Yorug' | Qorong'i | Ishlatish |
|---|---|---|---|
| `bg-bg` | #f3f3f2 | #1e2228 | sahifa foni |
| `bg-surface` | #fff | #2a2f37 | karta, panel, input |
| `bg-surface-2` | stone-25 | #353a43 | jadval sarlavhasi, footer, ichki karta |
| `bg-sunken` | stone-100 | #23272e | trek, skeleton, ikon fon |
| `bg-hover` / `bg-active` / `bg-selected` | 4.5% / 8% qora, emerald-50 | 5% / 9% oq, emerald 22% | holatlar |
| `text-fg` / `text-muted` / `text-subtle` / `text-disabled` | stone-900/600/500/400 | #ecebe7/#b3afa6/#918c82/#5e5a52 | matn ierarxiyasi |
| `border-line` / `border-line-strong` / `border-line-subtle` | stone-200/300/100 | oq 9%/16%/5% | chegaralar (input = strong) |
| `bg-primary` (+`-hover`,`-active`,`text-primary-fg`) | emerald-700 #1c4b43 | emerald-400 #4f9585 | asosiy tugma, tanlangan |
| `bg-primary-soft` / `text-primary-soft-fg` | emerald-50 / 700 | emerald 20% / 200 | yumshoq tugma, aktiv menyu |
| `bg-accent` / `-soft` / `text-accent-fg` | gold-400 #c8a951 / gold-50 / gold-700 | — / 14% / gold-300 | faqat urg'u (badge, aktiv indikator). Oltin yorug' fonda **matn sifatida ishlatilmaydi** |
| `success` / `warning` / `danger` / `info` / `violet` (+`-soft`, `-fg`, `-line`) | green-600 / amber-600 / red-600 / blue-600 / violet-600 | yorqinroq 400/500 | holat, ogohlantirish |
| `neutral-soft` / `neutral-fg` / `neutral-line` | stone-100/700/200 | oq 6%/#c9c5bc | neytral chip |
| `bg-nav`, `text-nav-fg`, `text-nav-muted`, `bg-nav-hover`, `bg-nav-active`, `text-nav-active-fg`, `border-nav-line` | oq qobiq | #1a1d22 slate qobiq | sidebar, topbar |
| `bg-chart-1..4`, `--mk-chart-fill` | emerald-500, gold-400, stone-400, emerald-300 | emerald-400, gold, #5b6370 | grafiklar |
| `bg-heat-done/warn/empty` | emerald / gold / stone-200 | emerald-400 / gold / #3a404a | heatmap |
| `ring` (`--mk-ring`) | emerald-500 (oqqa ≥ 3:1) | emerald-300 | fokus halqasi; sidebar ichida oltin |

### Tipografiya
Shrift: `Inter` (o'rnatilgan bo'lsa) → `system-ui` stek (`--mk-font-sans`). Keyin `next/font/local` bilan Inter self-host qilish mumkin (root layout egasi bilan). Raqamlar: `.mk-num` (tabular-nums) — summa, vaqt, jadval raqamlari.
| Klass | o'lcham/qator | Ishlatish |
|---|---|---|
| `text-2xs` | 11/14 | rail yorlig'i, legend |
| `text-xs` | 12/16 | badge, hint, xato, jadval sarlavhasi |
| `text-sm` | 13/18 | tugma, input, yorliq, ikkilamchi |
| `text-base` | 14/20 | asosiy matn (html bazasi 14px) |
| `text-lg` | 16/24 | modal/drawer sarlavhasi |
| `text-xl` | 18/26 | bo'lim |
| `text-2xl` bold | 22/28 | `PageHeader` sarlavha |
| `text-3xl` semibold | 28/34 | KPI raqam |
Vaznlar: 400 matn, 500 yorliq/tugma, 600 sarlavha, 700 sahifa sarlavhasi.

### O'lcham, bo'shliq, radius, soya
- **4px grid**: Tailwind spacing (`1`=4px). Panel ichi `p-4 md:p-5`, sahifa `p-4 md:p-6`, maydonlar orasi `gap-4`, jadval katakchasi `--mk-cell-px` 12px (compact 10px).
- **Boshqaruv balandligi**: `--mk-h-xs` 24, `--mk-h-sm` 28, `--mk-h-md` 32 (standart), `--mk-h-lg` 40. **Coarse pointer (mobil)**: 32/40/44/48 — 44px tap maqsadi avtomatik.
- **Zichlik**: `data-density="comfortable"` qator 40px (standart), `"compact"` 32px (mobil: 48/44). DataTable o'zi almashtiradi.
- **Radius**: `rounded-xs` 4, `-sm` 6, `-md` 8 (input, tugma), `-lg` 12, `-xl` 16 (ichki karta, doska kartasi), `rounded-panel` (yorug' 22px, qorong'i 16px — sahifa panellari, modal), `rounded-full` (pill: chip, filtr, panel amallari, topbar tugmalari).
- **Soya**: past, iliq. `shadow-xs` (tugma), `-sm`, `-md` (dropdown, popover), `-lg` (modal, drawer, toast). Panellar soyasiz — faqat 1px `border-line`.
- **Qobiq**: topbar 52px, rail 60px, modul paneli 232px.

### Z-index
`sticky 10` (jadval sarlavhasi) · `topbar 20` · `sidebar 30` · `dropdown 40` · `overlay 50` · `drawer 60` · `modal 70` · `popover 80` · `toast 90` · `tooltip 100`. Modal/Drawer — native `<dialog>` (top layer), toast hududi `popover="manual"` (dialog ustida ko'rinadi).

### Harakat
`--mk-dur-fast` 120ms (hover, rang), `--mk-dur-base` 180ms (popover, modal), `--mk-dur-slow` 260ms (drawer); `--mk-ease` `cubic-bezier(.2,0,0,1)`. `prefers-reduced-motion` — barcha animatsiya o'chadi.

### Mavzu
`<html data-theme="light|dark">`; `localStorage["mk-theme"]`, yo'q bo'lsa tizim afzalligi. Topbar'da ☀/☾ pill. Tailwind `dark:` variant shu atributga bog'langan.

## 2. Holat ranglari (yagona manba: `ORDER_STATUS`, `LEAD_STATUS`, `PUBLISH_STATUS` — `ui/Badge.tsx`)
| Buyurtma | Ton | | Ariza | Ton | | Sahifa | Ton |
|---|---|---|---|---|---|---|---|
| new — Yangi | info (ko'k) | | new — Yangi | info | | draft — Qoralama | neutral |
| confirmed — Tasdiqlangan | primary (emerald) | | contacted — Bog'lanildi | warning | | published — E'lon qilingan | success |
| preparing — Tayyorlanmoqda | warning (amber) | | scheduled — Rejalashtirildi | primary | | archived — Arxiv | warning |
| ready — Tayyor | violet | | done — Bajarildi | success | | | |
| completed — Yakunlangan | success (yashil) | | lost — Rad etildi | neutral | | | |
| cancelled — Bekor qilingan | danger (qizil) | | | | | | |
Rang hech qachon yagona belgi emas: har pill'da matn + nuqta. Ariza holatlari B1 sxemasidan boshqacha bo'lsa — kalitlarni moslang (QUESTIONS).

## 3. Accessibility qoidalari
- WCAG 2.2 AA: matn ≥ 4.5:1, katta matn/ikon/chegara ≥ 3:1. Oltin (#c8a951) oq fonda matn uchun **taqiqlangan** (2.2:1) — `text-accent-fg` (gold-700) ishlating.
- Fokus doim ko'rinadi: `:focus-visible` 2px `ring` + 2px offset; inputlarda chegara + 25% halqa. `outline: none` faqat o'rnini bosuvchi bilan.
- Klaviatura: barcha amal klaviaturadan; Tabs ←/→/Home/End; Menu ↑/↓/Home/End/harf; Combobox ↓/↑/Enter/Esc; DatePicker strelkalar/PgUp/PgDn; Modal/Drawer Esc + fokus tuzog'i + fokusni qaytarish; `⌘K` qidiruv, `[` sidebar.
- Har ikon-tugma `label` (aria-label) majburiy. Tooltip — faqat qo'shimcha ma'lumot.
- Forma: `FieldRow` label ↔ control, `aria-describedby` (hint/xato), `aria-invalid`, majburiy `*` + sr-only "(majburiy)".
- Mobil: coarse pointer'da ≥ 44px; sidebar < 1024px → chap drawer.
- Holatlar: `aria-busy` (yuklanish), `role=alert` (xato toast/alert), `aria-live` (toast), `aria-sort` (jadval), `aria-current="page"` (menyu, breadcrumb).

## 4. Komponent API (qisqa)
Barchasi `@/components/ui` dan. Matnlar `ui/strings.tsx` (`UiStringsProvider` bilan ru/en).
| Komponent | Asosiy props |
|---|---|
| `Button` | `variant: primary\|secondary\|ghost\|soft\|danger\|danger-ghost\|link`, `size: xs\|sm\|md\|lg`, `shape: rounded\|pill`, `loading`, `iconLeft`, `iconRight`, `fullWidth` + button attrs |
| `IconButton` | `icon`, `label` (majburiy), `variant`, `size`, `shape`, `loading`, `dot` |
| `Input` | `size`, `iconLeft`, `prefix`, `suffix` + input attrs (FieldRow ichida id/aria avtomatik) |
| `Textarea` | `autoGrow` + attrs · `Select` `options: {value,label}[]`, `placeholder`, `size` (native) |
| `SearchInput` | `value`, `onChange(v)`, `shortcut` (Esc tozalaydi) |
| `NumberInput` | `value: number\|null`, `onChange`, `min`, `max`, `step`, `stepper`, `suffix` — "12 000" formatlash, ↑/↓ |
| `MoneyInput` | `value: number\|null` (butun so'm), `onChange` — "45 000 so'm" |
| `Checkbox` | `label`, `description`, `indeterminate` + input attrs · `Switch` `checked`, `onCheckedChange`, `label`, `description`, `size` |
| `RadioGroup` | `name`, `value`, `onChange`, `options`, `variant: default\|cards\|segmented`, `orientation` |
| `Combobox` | `options: {value,label,hint?,disabled?}[]`, `value: string\|null`, `onChange`, `clearable`, `filter` |
| `DatePicker` | `value: "YYYY-MM-DD"\|null`, `onChange`, `min`, `max`, `clearable` |
| `I18nField` | `label`, `value: {uz,ru,en}`, `onChange`, `multiline`, `required` (uz), `errors: {uz?,ru?,en?}`, `maxLength`, `hint` |
| `FileDrop` | `onFiles(File[])`, `accept`, `multiple`, `maxSize`, `onReject` · `ImagePicker` `value: url\|null`, `onChange(File\|null)`, `aspect` |
| `Badge` | `tone: neutral\|primary\|accent\|success\|warning\|danger\|info\|violet`, `variant: soft\|outline\|solid`, `size`, `icon`, `dot` |
| `StatusPill` | `status` + `map` (ORDER_STATUS/LEAD_STATUS/PUBLISH_STATUS) yoki `label`+`tone` |
| `Tabs` / `TabPanel` | `items: {id,label,count?,dot?,disabled?}[]`, `value`, `onChange`, `idBase`, `variant: line\|pill`, `size` |
| `Card` | `title`, `subtitle`, `actions`, `eyebrow` (UPPERCASE chiziq), `footer`, `padding: none\|sm\|md` |
| `Stat` | `label`, `value`, `unit`, `delta` (%), `deltaLabel`, `icon`, `loading`, children |
| `ProgressBar`, `Donut`, `BarChart`, `AreaChart`, `Heatmap` | oddiy SVG/CSS vidjetlar (dashboard) |
| `Board` / `BoardColumn` / `BoardCard` | ustun: `title`, `count`, `tone`, `onAdd`, `addLabel`, `width`; karta: `title`, `meta`, `chips`, `footer`, `onClick`, `selected` |
| `DataTable<T>` | `columns: Column<T>[]` (`id`, `header`, `cell`, `sortable`, `sortValue`, `align`, `width`, `hideable`, `defaultHidden`, `truncate`, `wrap`), `rows`, `getRowId`, `caption`, `sort`/`onSortChange` (yo'q bo'lsa klientda), `selected: Set<string>`/`onSelectedChange`, `bulkActions(ids, clear)`, `rowActions(row)`, `onRowClick`, `pagination` (Pagination props), `loading`, `error`, `onRetry`, `empty`, `density`/`onDensityChange`, `toolbar`, `stickyHeader`, `maxHeight` (sticky sarlavha uchun kerak) |
| `Pagination` | `page`, `size`, `total`, `onPageChange`, `onSizeChange`, `sizes` (API `meta` bilan mos) |
| `Toolbar` | children (chap), `end` (o'ng) · `FilterChips` `options`, `value` ("" = hammasi), `onChange` · `FilterBar` `active: {id,label}[]`, `onRemove`, `onClear` |
| `Modal` | `open`, `onClose`, `title`, `description`, `footer`, `size: sm\|md\|lg\|xl`, `dismissible`, `initialFocus` |
| `Drawer` | Modal + `side: right\|left`, `headerExtra` — **tahrirlash formalari uchun standart** |
| `ConfirmDialog` | `open`, `onClose`, `onConfirm` (Promise → loading), `title`, `description`, `confirmLabel`, `tone: danger\|primary`, `typeToConfirm` |
| `useToast()` | `toast({title, description, tone, duration, action:{label,onClick}})`, `success(t,d)`, `error(t,d)`, `dismiss(id)`. Provider — qobiqda |
| `Tooltip` | `content`, `side`, child = focusable element |
| `DropdownMenu` | `trigger={(p) => <Button {...p}/>}`, `items: {id,label,icon,onSelect,href,danger,disabled,shortcut,checked} \| {type:"separator"} \| {type:"label"}`, `align`, `side`, `header` |
| `Breadcrumbs` | `items: {label, href?}[]` · `PageHeader` `title`, `description`, `meta`, `actions`, `breadcrumbs`, `tabs` |
| `EmptyState` | `icon`, `title`, `description`, `action`, `compact` · `Alert` `tone`, `title`, `action` · `Skeleton` · `Spinner` · `Kbd` |
| `FieldRow` | `label`, `hint`, `error`, `required`, `optional`, `disabled`, `layout: top\|side` (side — konteyner ≥ 520px), `labelAside` |
| `FormSection` | `title`, `description`, `actions`, `columns: 1\|2\|3` · `FormActions` `sticky` |
| `Icon` | `name: IconName` (`iconNames` ro'yxati, /kit'da ko'rish), `size`, `strokeWidth` |
| format | `formatNumber`, `formatMoney`, `parseMoney`, `formatDate`, `formatDateTime`, `toIsoDate`, `fromIsoDate`, `formatPhone` |

## 5. Qobiq (shell)
- `src/app/(admin)/layout.tsx`: `requirePageUser` (B2) → `filterNav(NAV, can)` serverda → `<AdminShell nav user tenants logoutAction>`.
- Menyu konfiguratsiyasi **bitta fayl**: `src/components/shell/nav.ts` (`NAV`, `filterNav(groups, can)`, `findActive`). Har band `perm` (B2 `rbac.ts` ruxsatlari). Ruxsatsiz band ko'rinmaydi (faqat UX — himoya serverda).
- Desktop: rail (modul ikonlari) + modul paneli (guruh bandlari, `[` bilan yig'iladi, holat localStorage'da). < 1024px: hamburger → chap drawer (barcha guruhlar).
- Topbar: breadcrumb (Guruh / Band — avtomatik), `⌘K` tezkor o'tish (hozir navigatsiya; global qidiruv — B3), bo'lim tanlagich (tenants berilsa), ☀/☾, qo'ng'iroqcha, foydalanuvchi menyusi, "Chiqish" pill (B2 `logoutAction`).
- Sahifa ichida chuqurroq yo'l (masalan `Buyurtmalar / MK-…`) — `PageHeader breadcrumbs`.

## 6. Qo'llanma (D2 uchun qisqa)
- Ro'yxat sahifasi: `PageHeader` (sarlavha + asosiy amal) → `FilterBar`/`FilterChips` → `DataTable` (toolbar'da `SearchInput`) → yaratish/tahrirlash `Drawer`da `FormSection`+`FieldRow`.
- Dashboard: `Stat` qatori (4 ta) → `Card eyebrow` vidjetlar; panel amali `Button size="xs" shape="pill"`.
- Buyurtmalar doskasi: `Board` + `BoardColumn tone={ORDER_STATUS[s].tone}` + `BoardCard`.
- Xavfli amal: `ConfirmDialog` (bulk o'chirish — `typeToConfirm`). Natija — `toast`.
- Ranglarni to'g'ridan-to'g'ri hex bilan yozmang; yangi token kerak bo'lsa — D1 ga.
