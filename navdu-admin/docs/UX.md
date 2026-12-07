# UX — Malik Karvon boshqaruv paneli (D2)

Uslub: ERP zichligi (Odoo / SAP Fiori / Linear) + egasining vizual namunasi (TAMU LMS dashboard): to'q qobiq, yumaloq panellar, panel sarlavha chizig'i (chapda nom, o'ngda kichik konturli pill-amal), yorug'/qorong'i rejim. Bitta ekran = bitta vazifa; ro'yxat → yon panel (drawer) forma; klaviatura birinchi.
Til: interfeys o'zbekcha (lotin). Kontent maydonlari uz/ru/en tablarida (uz majburiy).

## 1. Axborot arxitekturasi (sidebar)

| Guruh | Band | Marshrut | Ruxsat (ko'rish) |
|---|---|---|---|
| — | Boshqaruv paneli | `/` | hamma |
| Kontent | Sahifalar | `/pages`, `/pages/[id]` | `pages.read` |
| | Menyu va navigatsiya | `/navigation` | `navigation.read` |
| | Galereya | `/gallery` | `gallery.read` |
| | Media | `/media` | `media.read` |
| | Savollar | `/faq` | `faq.read` |
| Yo'nalishlar | Restoranlar | `/venues`, `/venues/[id]` (menyu muharriri) | `menu.read` |
| | Gullar do'koni | `/shop`, `/shop/[id]` | `shop.read` |
| | VR zona | `/vr` | `vr.read` |
| | Issiqxona | `/greenhouse` | `greenhouse.read` |
| | Setlar | `/sets` | `sets.read` |
| | Marshrutlar | `/tours`, `/tours/[id]` | `tours.read` |
| | Dasturlar | `/programs` | `programs.read` |
| | Hamkorlar | `/partners` | `partners.read` |
| Savdo | Buyurtmalar | `/orders` (doska/jadval), `/orders/[id]` | `orders.read` |
| | Arizalar | `/leads`, `/leads/[id]` | `leads.read` |
| Tizim | Foydalanuvchilar | `/users` | `users.read` (owner) |
| | Bo'limlar | `/tenants` | `tenants.read` (owner) |
| | Sozlamalar | `/settings` | `settings.read` |
| | Audit | `/audit` | `audit.read` |
| | Xavfsizlik | `/security` | `security.read` |

Qoidalar:
- Ruxsati yo'q band sidebar'da **ko'rsatilmaydi** (yashirish UI qulayligi uchun; himoya serverda).
- Menejer bitta bo'limga bog'langan bo'lsa, "Yo'nalishlar" guruhida faqat o'z bandi, topbar'da bo'lim nomi (tanlovsiz). Bir nechta bo'lim bo'lsa — topbar'da bo'lim tanlagich (`?tenant=` emas, sessiya darajasida saqlanadi).
- Topbar: global qidiruv (`⌘K`), yangi buyurtma hisoblagichi (qo'ng'iroqcha), foydalanuvchi menyusi (profil, parolni almashtirish, chiqish).
- Breadcrumb har sahifada: `Guruh / Band / Yozuv`.

## 2. Rollar va asosiy yo'llar (journeys)

**Egasi (owner)** — ertalab: Dashboard → bugungi buyurtmalar/tushum, bo'limlar kesimi → qizil ko'rsatkich (bekor qilinganlar ko'p) → Buyurtmalar filtrlangan → Audit. Haftada: Foydalanuvchilar (yangi menejer qo'shish, bo'limga bog'lash), Xavfsizlik (bloklangan IP'lar), Sozlamalar.

**Restoran menejeri** — smena boshida: Buyurtmalar doskasi (faqat o'z oshxonasi) ochiq turadi, yangi buyurtma ovoz + ko'k chaqnash → "Tasdiqlash" (`C`) → "Tayyorlanmoqda" → "Tayyor" → "Yakunlandi". Kun davomida: Restoranlar → o'z oshxonasi → menyu: taom tugadi → "Mavjud" o'chirgich (bir bosish); narx o'zgardi → jadvalda narxni inline tahrirlash (Enter saqlaydi). Kamdan-kam: yangi taom (drawer forma, surat Media'dan).

**Gul do'koni menejeri** — Gullar do'koni → kategoriya filtri → mahsulot → variantlar jadvali (narx/qoldiq inline). Buyurtmalar doskasi (`type=flowers`). Mahsulotni o'chirish o'rniga "Faol emas".

**Operator** — Arizalar ro'yxati (yangi birinchi) → ariza → qo'ng'iroq qilish (tel: havola) → holat "Bog'lanildi"/"Tasdiqlandi", izoh, mas'ul o'zi. Buyurtmalarni ko'radi va holatini o'zgartiradi, narx/menyu tahrir qilolmaydi.

**Muharrir (editor)** — Sahifalar → sahifa → bloklar ro'yxati → blokni tahrirlash (uz/ru/en) → "Qoralama saqlash" → "Ko'rib chiqish" (preview havola) → "E'lon qilish". Media: yuklash, alt matn to'ldirish. Galereya: tartiblash.

## 3. Umumiy ekran qoliplari

### 3.1 ResourceListPage (ro'yxat)
`PageHeader (sarlavha, soni, asosiy tugma "Yangi" N)` → `Toolbar (qidiruv /, filtrlar chiplari, saqlangan ko'rinishlar, ustunlar, eksport CSV)` → `DataTable` → `Pagination` → `BulkBar` (tanlanganda pastdan chiqadi).
- URL holati: `?q=&sort=-createdAt&page=1&size=25&f.status=new` — havolani ulashish mumkin, orqaga tugmasi ishlaydi.
- Qidiruv 300 ms debounce. Saralash: ustun sarlavhasini bosish (asc → desc → yo'q).
- Holatlar: **yuklanmoqda** (skelet qatorlar, 8 ta), **bo'sh** (illyustratsiyasiz: matn + asosiy amal "Birinchi taomni qo'shing"), **filtr natijasiz** ("Hech narsa topilmadi" + "Filtrlarni tozalash"), **xato** (xabar + "Qayta urinish").
- Qator: bosish → drawer'da ochish (yoki tafsilot sahifasi, murakkab yozuvlar uchun). O'ng chetda `⋯` menyu: Tahrirlash, Nusxalash, O'chirish.
- Zichlik: qator balandligi 36 px, raqamlar o'ngga tekislangan, tabular-nums, pul `1 250 000 so'm`.

### 3.2 ResourceForm (forma)
- zod sxema + maydon konfiguratsiyasi (`{ name, label, kind: text|textarea|number|money|select|switch|i18n|image|date|tags, help, width }`).
- Drawer (oddiy yozuvlar) yoki sahifa (murakkab). Pastki panel yopishqoq: "Bekor qilish" `Esc`, "Saqlash" `⌘S`.
- Validatsiya: blur'da va submit'da; xato maydon ostida qizil matn; birinchi xatoli maydonga fokus; server `fields` xatolari ham shu joyga.
- Optimistik qulf: forma `version` yuboradi; 409 → sariq banner "Bu yozuvni boshqa foydalanuvchi o'zgartirdi (HH:MM, Ism). [Yangisini yuklash] [Baribir ustiga yozish — faqat owner]".
- Saqlanmagan o'zgarishlar: drawer yopilishida / sahifadan chiqishda tasdiq "O'zgarishlar saqlanmagan. Chiqasizmi?"; `beforeunload` ham.
- Muvaffaqiyat: toast "Saqlandi" (3 s), drawer yopiladi, ro'yxat yangilanadi.
- i18n maydon: `uz | ru | en` tablari, bo'sh tilda kulrang nuqta; uz bo'sh bo'lsa xato.

### 3.3 Klaviatura (global)
| Tugma | Amal |
|---|---|
| `⌘K` | Global qidiruv / buyruq palitrasi |
| `/` | Ro'yxat qidiruviga fokus |
| `N` | Yangi yozuv (ro'yxatda) |
| `J` / `K` | Keyingi / oldingi qator |
| `Enter` | Tanlangan qatorni ochish |
| `X` | Qatorni belgilash (bulk) |
| `⌘S` | Saqlash |
| `Esc` | Drawer/modalni yopish |
| `G` keyin `O` / `L` / `P` / `D` | Buyurtmalar / Arizalar / Sahifalar / Dashboard |
| `?` | Tugmalar ro'yxati |

### 3.4 O'chirish
Yumshoq o'chirish. Tasdiq modali yozuv nomi bilan; 5 s "Bekor qilish" toasti. Ko'p yozuvni o'chirish (bulk) — tasdiqda soni ko'rsatiladi. Bog'langan yozuvlar bor bo'lsa (masalan kategoriyada taomlar) — server CONFLICT, UI xabar beradi.

## 4. Ekranlar inventari

Belgilar: **A** — asosiy amallar, **U** — ustunlar, **F** — filtrlar, **M** — forma maydonlari (validatsiya), **B** — bo'sh holat, **Bulk**, **⌨**.

### Boshqaruv paneli `/`
- Maqsad: bugungi holat bir qarashda. Davr tanlagich: Bugun / 7 kun / 30 kun.
- KPI kartalari: Bugungi buyurtmalar (soni, kechagiga nisbatan %), Tushum (yakunlangan, so'm), Yangi (kutilayotgan) buyurtmalar — qizil agar > 0 va 10 daqiqadan eski, Yangi arizalar, O'rtacha chek.
- Vizual (D1 `Card/Stat/ProgressBar/Donut/Heatmap`): katta raqamli KPI plitkalari; bo'limlar (yoki oylar) bo'yicha gorizontal progress-barlar (tushum ulushi); buyurtma turlari donut + % chiplar ro'yxati; kunlik buyurtmalar kalendar issiqlik xaritasi (yashil = reja bajarildi, sariq = past, kulrang = buyurtma yo'q).
- Bo'limlar kesimi jadvali: Bo'lim | Buyurtmalar | Tushum | Bekor % | Yangi.
- Oxirgi 10 buyurtma (holat nishoni bilan) va oxirgi 10 ariza.
- Menejer faqat o'z bo'limini ko'radi (kesim jadvali yo'q). Editor: kontent kartalari (qoralama sahifalar, alt-matnsiz media).
- B: "Bugun hali buyurtma yo'q".

### Sahifalar `/pages`
- A: Yangi sahifa, Ochish, E'lon qilish, Nusxalash, Saytda ko'rish.
- U: Sarlavha (uz) · Slug · Holat (Qoralama/E'lon qilingan/O'zgarish bor) · Bo'lim · Bloklar soni · Tahrirlangan (vaqt, kim).
- F: holat, bo'lim. Bulk: e'lon qilish, qoralamaga qaytarish.
- M (yangi): slug (`^/[a-z0-9\-/]*$`, unikal), sarlavha i18n, bo'lim (ixtiyoriy), shablon (bo'sh / mavjud sahifadan nusxa).
- B: "Sahifalar yo'q — saytdan import seed orqali bo'ladi".

### Sahifa muharriri `/pages/[id]` (BlockEditor) — §5.3

### Menyu va navigatsiya `/navigation`
- Ikki daraxt: Asosiy menyu, Footer. Element: nom i18n, havola (ichki sahifa tanlagich yoki URL), yangi oynada, ko'rinadimi. Sudrab tartiblash + chuqurlik (max 2). Qoralama → E'lon.
- ⌨: `Alt+↑/↓` ko'chirish, `Tab`/`Shift+Tab` chuqurlik.

### Galereya `/gallery`
- Panjara (grid) ko'rinishi + jadval. A: yuklash (Media'dan tanlash), tartiblash (sudrab), bo'lim (chapter) bo'yicha guruhlash.
- U: Rasm · Izoh (uz) · Bo'lim · Kredit · O'lcham · Tartib. F: bo'lim. Bulk: bo'limni o'zgartirish, o'chirish.
- M: rasm (majburiy), izoh i18n, bo'lim (select), kredit, tartib.

### Media `/media`
- Grid (default) / jadval. Yuklash: sudrab tashlash zonasi, bir nechta fayl, progress; ruxsat: jpg/png/webp/avif/svg(yo'q — xavfsizlik)/pdf, ≤ 10 MB.
- U: Ko'rinish · Fayl nomi · Turi · O'lcham (px, KB) · Alt bormi · Papka · Bo'lim · Yuklangan.
- F: turi, papka, "alt yo'q", bo'lim. Bulk: papkaga ko'chirish, o'chirish (ishlatilayotgan bo'lsa ogohlantirish "3 sahifada ishlatilgan").
- Tafsilot drawer: katta ko'rinish, alt i18n (uz majburiy), kredit/litsenziya, URL nusxalash, qayerda ishlatilgani.
- MediaPicker (modal) — boshqa formalar shu orqali rasm tanlaydi.

### Savollar `/faq`
- Jadval + sudrab tartiblash. U: Savol (uz) · Tillar (uz ru en nuqtalari) · Faol · Tartib. M: savol i18n (uz ≤ 200), javob i18n (uz majburiy), faol.

### Restoranlar `/venues` → `/venues/[id]` — §5.2
- Ro'yxat U: Muqova · Nom · Turi · Taomlar soni · Mavjud emas soni · Namuna · Faol. M (oshxona): nom i18n, slug, turi, tavsif i18n, muqova, ish vaqti, telefon, faol.

### Gullar do'koni `/shop`
- U: Surat · Nom · Kategoriya · Narx (min–max) · Variantlar · Qoldiq · Faol. F: kategoriya, faol, qoldiq kam (<5).
- `/shop/[id]`: asosiy (nom i18n, tavsif i18n, kategoriya, suratlar ko'p, faol) + Variantlar jadvali (SKU unikal, label i18n, narx > 0 butun, qoldiq ≥ 0 ixtiyoriy) inline tahrir. Kategoriyalar alohida tab (tartiblash).
- Bulk: faollashtirish/o'chirish, kategoriyani o'zgartirish.

### VR zona `/vr`
- Tablar: Attraksionlar | Narxlar. U: Surat · Nom · Kategoriya (VR/Arcade/Bolalar/Do'kon) · Yosh · Narx turi · Faol. M: nom i18n, kategoriya, tur, yosh (min), faktlar (teglar), surat, narx turi (seans/alohida/bepul), narx.
- Narxlar formasi: seans narxi, bolalar kirish, stol o'yinlari (money).

### Issiqxona `/greenhouse`
- Tablar: Ekinlar | Turlar (ekskursiya) | Mahsulotlar. Har biri ResourceListPage.

### Setlar `/sets`
- U: Kod (A–E) · Nom · Kim uchun · Narx yoki "Operator aniqlaydi" · Faol. M: kod (1 harf, unikal), nom i18n, kim uchun i18n, tarkib (ro'yxat i18n), narx (bo'sh = operator), surat.

### Marshrutlar `/tours`
- U: Kod · Nom · Davomiyligi · Qadamlar soni · Narx · Faol. `/tours/[id]`: asosiy + qadamlar (tartiblanadigan ro'yxat: diqqatga sazovor joy tanlagich + izoh). Tab: Diqqatga sazovor joylar (landmarks: zona, teglar, tavsif, kredit).

### Dasturlar `/programs`, Hamkorlar `/partners`
- Standart ro'yxat + drawer forma (nom i18n, turi, tavsif i18n, surat, havola, faol, tartib).

### Buyurtmalar `/orders` — §5.1
- Jadval U: Raqam · Vaqt (nisbiy, hover'da aniq) · Mijoz · Telefon · Turi · Bo'lim · Summa · Holat · Manba.
- F: holat, turi, bo'lim, sana oralig'i, manba. Bulk: holatni o'zgartirish (faqat ruxsat etilgan o'tish), eksport.
- `/orders/[id]`: mijoz, pozitsiyalar (nom, narx nusxasi, soni, summa), jami, izoh, StatusTimeline, holat tugmalari, "Chop etish" (oshxona cheki).
- Admin buyurtma kiritish (telefon orqali): drawer — mijoz, bo'lim, pozitsiyalar (katalogdan qidirish), narx **serverda** hisoblanadi, UI faqat ko'rsatadi.

### Arizalar `/leads`
- U: Vaqt · Ism · Telefon · Nima (marshrut/set/master-klass) · Sana · Odamlar · Holat · Mas'ul.
- F: holat, turi, mas'ul ("meniki"), sana. Bulk: mas'ul tayinlash, holat.
- Holatlar (B1 sxemasi): Yangi → Ishlanmoqda → Yakunlandi | Bekor qilindi | Spam. Tafsilot: izohlar tasmasi + StatusTimeline.

### Foydalanuvchilar `/users` (owner)
- U: Ism · Login/email · Rol · Bo'limlar · Holat (faol/bloklangan) · Oxirgi kirish. F: rol, holat, bo'lim.
- M: ism (2–80), email (format, unikal), rol (select), bo'limlar (multi, rol=manager bo'lsa majburiy), vaqtinchalik parol (≥ 12 belgi, generatsiya tugmasi, faqat yaratishda ko'rinadi), faol.
- A: Parolni tiklash, Sessiyalarni tugatish, Bloklash. O'zini o'chirish/rolini tushirish mumkin emas (UI o'chiradi, server ham).

### Bo'limlar `/tenants` (owner)
- U: Nom · Turi · Slug · Menejerlar · Telegram · Faol. M: nom i18n, turi (restaurant | flower_shop | vr_zone | greenhouse | park | tours | other), slug, Telegram chat ID, telefon, ish vaqti, faol.

### Sozlamalar `/settings`
- Bo'limli forma (chap ichki navigatsiya): Umumiy (sayt nomi, telefonlar), Ijtimoiy tarmoqlar, Telegram (bot token — faqat "o'rnatilgan/yo'q", qiymat ko'rsatilmaydi), SEO standartlari, Buyurtma (ish vaqti, minimal summa).

### Audit `/audit`
- Faqat o'qish. U: Vaqt · Foydalanuvchi · Amal · Resurs · Yozuv · IP. F: foydalanuvchi, resurs, amal, sana. Qator → drawer: oldin/keyin farqi (diff, o'zgargan maydonlar ajratilgan).

### Xavfsizlik `/security`
- Tablar: Hodisalar (Vaqt · IP · Turi · Maydon · Namuna (qisqartirilgan, escape) · UA) | Bloklangan IP (IP · Sabab · Muddat · Kim; A: Blokdan chiqarish, Qo'lda bloklash) | Faol sessiyalar (Foydalanuvchi · IP · UA · Oxirgi faollik; A: Tugatish).

### Kirish `/login`
- Email/login, parol (ko'rsatish tugmasi), "Kirish". Xatolar: umumiy "Login yoki parol noto'g'ri" (qaysi biri ekanini aytmaydi); rate-limit "Juda ko'p urinish. N daqiqadan so'ng qayta urining"; bloklangan akkaunt. `?next=` ga qaytish (faqat ichki yo'l).

## 5. Asosiy oqimlar

### 5.1 Buyurtma qabul qilish doskasi (OrderBoard)
- Ko'rinish almashtirgich: **Doska** | **Jadval** (`V`). Ustun sarlavhalari pill shaklida (rang nuqtasi + nom + son), kartalar ixcham, kichik tur/bo'lim chiplari; "Yangi" ustunida arvoh (ghost) "Qo'shish +" tugmasi (telefon buyurtmasi). Doska ustunlari: Yangi · Tasdiqlangan · Tayyorlanmoqda · Tayyor · Yakunlangan (bugun) — Bekor qilinganlar yig'ilgan pastki satrda.
- Karta: raqam, nisbiy vaqt (yangi'da taymer, 10 daqiqadan oshsa qizil), mijoz ismi, pozitsiyalar qisqacha ("2× Osh, 1× Choy +2"), summa, bo'lim nishoni (owner uchun).
- Holat o'zgartirish: kartani keyingi ustunga sudrash **yoki** kartadagi asosiy tugma ("Tasdiqlash" → "Tayyorlashni boshlash" → "Tayyor" → "Topshirildi"); bekor qilish — `⋯` → sabab (majburiy) modali. Ruxsat etilmagan o'tish (`ORDER_TRANSITIONS`: masalan orqaga sakrash) — sudrash rad etiladi. Tasdiqlangan → Tayyor/Yakunlangan to'g'ridan-to'g'ri mumkin (tez buyurtmalar).
- Klaviatura: `J/K` karta tanlash, `C` tasdiqlash, `→` keyingi holat, `Shift+X` bekor qilish, `Enter` tafsilot.
- **Yangi buyurtma signali**: 10 s polling (keyin SSE). Yangi karta ko'k chaqnash (2 s) bilan tushadi, qisqa ovoz (`/sounds/new-order.mp3`, ovoz yoqish/o'chirish tugmasi — brauzer avtoplay siyosati uchun birinchi bosishda faollashtiriladi), sahifa sarlavhasi `(3) Buyurtmalar`, topbar qo'ng'iroqchasi hisobi.
- Optimistik yangilash: karta darhol ko'chadi; server rad etsa — joyiga qaytadi + xato toasti (masalan 409 "Boshqa operator allaqachon o'zgartirgan").

### 5.2 Menyu tahrirlash (restoran)
- Chap: kategoriyalar ro'yxati (sudrab tartiblash, 18+ belgisi, taomlar soni, `+ Kategoriya`). O'ng: tanlangan kategoriya taomlari jadvali.
- Taom jadvali U: ⋮⋮ (sudrash) · Surat · Nom (uz) · Hajm · Narx (inline) · Mavjud (switch) · `⋯`.
- Inline narx: bosish → input (raqam, bo'sh joy ajratgich bilan), `Enter` saqlash, `Esc` bekor; xatoda qizil chegara + tooltip. Saqlanganda qisqa yashil belgi.
- Mavjudlik switch — darhol saqlanadi (optimistik), toast yo'q (shovqin bo'lmasin), xato bo'lsa qaytadi.
- Taomni boshqa kategoriyaga sudrash — kategoriya ustiga tashlash.
- Taom formasi (drawer): nom i18n (uz 2–120), tavsif i18n, hajm (matn), narx (butun, ≥ 0, ≤ 100 000 000), surat (MediaPicker), mavjud, kategoriya.
- Bulk: mavjud/mavjud emas, kategoriyaga ko'chirish, narxni % ga o'zgartirish (oldindan ko'rish bilan).

### 5.3 Sahifa quruvchi (BlockEditor)
- Uch qism: chap — bloklar ro'yxati (tartib, turi ikonkasi, sarlavha, yashirin belgisi); markaz — tanlangan blok formasi; yuqori — holat paneli.
- Blok amallari: Qo'shish (`+` → turlar katalogi: Hero, Matn, Rasm+matn, Galereya, Kartalar ro'yxati, CTA, FAQ, Ariza formasi, Hamkorlar, Bo'lim sarlavhasi (Chapter), Marshrutlar ro'yxati, HTML-siz boy matn), Tartiblash (sudrash, `Alt+↑/↓`), Nusxalash (`⌘D`), Yashirish/ko'rsatish (`H`), O'chirish (`⌫` tasdiq bilan).
- Blok formasi har tur uchun sxema (`blockRegistry: { type, label, icon, schema (zod), fields }`) — ResourceForm bilan bir xil maydon konfiguratsiyasi. Til tablari (uz/ru/en) yuqorida global: tanlangan til barcha bloklarda.
- Holat paneli: `Qoralama · Saqlangan 12:04` / `Saqlanmagan o'zgarishlar` · [Ko'rib chiqish ↗] (saytda `?preview=<token>`) · [Qoralama saqlash ⌘S] · [E'lon qilish] (tasdiq: o'zgarishlar ro'yxati).
- Versiyalar: o'ng drawer — ro'yxat (vaqt, kim, holat e'lon/qoralama), bittasini tanlash → farq (bloklar qo'shilgan/o'chirilgan/o'zgargan) → "Shu versiyani tiklash" (qoralamaga yuklanadi, e'lon alohida).
- SEO tab: title i18n (≤ 60 ogohlantirish), description i18n (≤ 160), OG rasm.
- Avto-saqlash qoralama (30 s, o'zgarish bo'lsa). Bir vaqtda tahrir — 409 banner (§3.2).

### 5.4 Media kutubxonasi — §4 Media. Yuklash → alt matn so'raladi (o'tkazib yuborish mumkin, lekin "alt yo'q" filtri va dashboard ogohlantirishi).

### 5.5 Foydalanuvchi va bo'lim boshqaruvi
- Yangi menejer: Foydalanuvchilar → Yangi → rol "manager" → bo'lim(lar) → vaqtinchalik parol (nusxalash tugmasi, bir marta ko'rsatiladi) → birinchi kirishda parolni almashtirish majburiy.
- Bo'limdan menejerni olib tashlash: Bo'limlar → bo'lim → Menejerlar tab → olib tashlash; sessiyalar avtomatik tugatiladi (server).

## 6. Holat nishonlari (ranglar)
| Holat | Rang |
|---|---|
| Yangi | ko'k |
| Tasdiqlangan | binafsha |
| Tayyorlanmoqda | sariq |
| Tayyor | yashil-havorang |
| Yakunlangan | yashil |
| Bekor qilingan / Rad etildi | kulrang (chizilgan) |
| Qoralama | kulrang · E'lon qilingan — yashil · O'zgarish bor — sariq |

## 7. Komponentlar (src/components/admin)
| Komponent | Vazifa |
|---|---|
| `ResourceListPage` | toolbar + filtrlar + DataTable + pagination + bulk bar, URL holati |
| `ResourceForm` | zod + maydon konfiguratsiyasi → forma; per-field xatolar, 409 banner, unsaved guard |
| `BlockEditor` | sahifa quruvchi (bloklar ro'yxati, blok formasi, til, holat paneli) |
| `OrderBoard` | kanban (sudrash, tugmalar, signal) |
| `StatusTimeline` | holat tarixi (kim, qachon, izoh) |
