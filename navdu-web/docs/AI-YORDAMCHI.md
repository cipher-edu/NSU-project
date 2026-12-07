# NavDU sayti: AI yordamchi uchun qo'llanma

Holat sanasi: 2026-12-03. Eskirgan bo'lishi mumkin, muhim narsani ishlatishdan oldin tekshiring.

## Muloqot
Foydalanuvchi o'zbek tilida yozadi; javob ham o'zbekcha.

## Loyiha
- Navoiy davlat universiteti (NDU, ruscha НГУ) sayti. Next.js 16, React 19. Git yo'q.
- Ma'lumotlar bazasi va admin panel yo'q. Matnlar: `src/content/pages.json`, `menu.json`, `telegram.json`. Rasmlar: `public/`.
- Tillar: UZ `/`, RU `/ru`, EN `/en`.

## Serverda ishlashi
- https://nsuni.uz -> nginx (`/etc/nginx/sites-available/nsuni.uz`) -> Docker `navdu-web`, `127.0.0.1:3060`.
- SSL: Let's Encrypt, certbot o'zi yangilaydi. `new.nsuni.uz` ham parallel ishlagan.
- Chiqarish: `docker compose up -d --build` (ishlab turgan saytni qayta yaratadi).
- Yangiliklar: `/etc/cron.d/navdu-web`, har kuni 06:00 (Toshkent) `scripts/telegram/update.sh`; log `update.log`. Cron saytni shu papkadagi koddan qayta quradi, ya'ni tugallanmagan o'zgarish ham saytga chiqib ketadi.
- Serverdagi Node eski: Node kerak bo'lsa `node:22-alpine` konteynerida ishlating.
- Serverda boshqa loyihalar ham bor, foydalanuvchi so'ramasa ularning konteyner va nginx fayllariga tegmang.

## cPanel (zaxira variant)
`bash scripts/cpanel/release.sh` -> `~/navdu-releases/navdu-cpanel-<sana>.zip`. Oxirgi zip (070808) oxirgi ruscha menyu shrifti tuzatishisiz. cPanel'da yangiliklar o'zi yangilanmaydi.

## Tarjima
- Telegram yangiliklari tarjima qilinmaydi (foydalanuvchi qarori).
- Kontent tarjimasi o'zbekcha matnning sha1 kaliti bo'yicha: o'zbekcha matn o'zgarsa, yangi tarjima kerak, aks holda `/ru`, `/en` da o'zbekcha chiqadi.
- Tartib: `python3 scripts/i18n/units.py <nom> <sahifa | menu>` -> `i18n/ru/`, `i18n/en/` -> `scripts/i18n/check.py`, `scripts/i18n/coverage.py`. Lug'at: `i18n/glossary.md`.
- Tasdiqlangan: ruscha qisqa nom НГУ; UZ va EN header'da NDU; manzil Abu Ali ibn Sino ko'chasi, 45.
- `~/navdu-i18n` ishlab chiqish nusxasi edi, jonli koddan orqada qolishi mumkin.

## Qilingan ishlar
- 2026-12-02: nsuz.uz suratlari loyiha suratlariga almashtirildi (`public/nsu/seal.png` eski gerb; hozirgi logo `logo.png`); footer'dan nsuz.uz yozuvi olindi; fakultet suratlari `src/lib/sections.ts` dagi `FACULTY_IMG` da.
- 2026-12-03: cPanel statik eksporti; nsuni.uz va SSL; canonical, robots, sitemap; saytdagi ariza formasi (`qabul.nsu.uz` havolalari o'rniga); Yandex interaktiv xarita; RU va EN versiyalar chiqarildi.

## Ochiq masalalar
- Ariza formasi serverga xabar yubormaydi, foydalanuvchining pochta dasturini ochadi (`admission@nsu.uz`). Telegram botga ulash taklif qilingan (token va chat ID kerak).
- Universitet tasdiqlashi kerak: talabalar soni (19 000+ / 19 500 ga yaqin / 19 500+); dasturlar soni (40 ga yaqin / 40 dan ortiq); tashkil etilish hujjati (PQ-378 yoki farmon); ilmiy bo'lim jadvallaridagi fakultetlar; qabul yillari (2025/2026 va 2026/2027); xodim ismlari va kafedra nomlari; inglizcha nom shakli.
- Yandex xaritasida bino eski nomda ("Pedagogika instituti").
- Dasturlar: magistratura 4 sahifada UZ/EN to'lov farqi; "Jismoniy madaniyat" kodi bo'sh; EN "Ingliz tili va adabiyoti" magistratura to'lov jadvali buzuq.
- [lang] tuzatishi va yangi logodan keyin cPanel eksporti sinalmagan.

## Zaxiralar
- `~/navdu-backup-20261203-*.tar.gz` (tarjimagacha: `-0706-tarjimagacha`), Docker obrazi `navdu-web:tarjimagacha`.
- To'liq yozishmalar arxivi: `~/navdu-sessiya-arxivi/`.

## Ta'lim dasturlari (2026-12-03)
- 53 bakalavriat va 30 magistratura dasturi, UZ/RU/EN: `src/content/programs/*.json`, manba ndu.uz namunaviy sayti (nusxasi `~/navdu-dasturlar/.src/ndu`).
- Qayta ajratish: `python3 -I scripts/programs/extract.py <ndu nusxasi> src/content/programs`; PDF: `bash scripts/programs/pdf.sh` (`public/files/programs/`).
- Ro'yxat bloki `programs-bachelor` / `programs-master` (pages.json), sahifa `src/views/ProgramPage.tsx`.
- Tekshirilsin: magistratura №1, 24, 27, 29 to'lovi UZ/RU da 9 700 000, EN da 11 640 000 so'm.
- 2026-12-03 10:28 da jonli saytga chiqarildi (zaxira `~/navdu-backup-20261203-1028-dasturlargacha.tar.gz`, obraz `navdu-web:dasturlargacha`). Rar hujjatlari bilan solishtiruv: `~/navdu-hisobot/`.
- Sport yo'nalishlari (9 ta) C3 kompetensiyasi namunada UZ/RU da yo'q edi, qo'lda qo'shildi (UZ rar hujjatidan, RU AI tarjimasi). extract.py qayta ishga tushirilsa yo'qoladi.
- 2026-12-03: yo'nalishlar ro'yxatiga filtrlar (soha kod bo'yicha, muddat, fan bo'yicha qidiruv, to'lov bo'yicha saralash; src/components/ProgramCatalog.tsx, src/lib/programs.ts). Zaxira: ~/navdu-backup-20261203-1037-filtrgacha.tar.gz, obraz navdu-web:filtrgacha.
- 20261203-1051: `?_rsc` qayta yo'naltirish aylanasi tuzatildi: `app/(intl)/[lang]` o'rniga `app/(ru)/ru` va `app/(en)/en`. `[lang]` segmentini qaytarmang. Yangi sahifa turi qo'shilsa, uch joyga qo'shiladi. Zaxira: `~/navdu-backup-20261203-1051-yonaltirishgacha.tar.gz`, obraz `navdu-web:yonaltirishgacha`.
- 20261203-1102: yangi yashil logo: `public/nsu/logo.png` va `src/app/favicon.ico` (asl fayl ~/navdu-hisobot/logo/logo-asl.png). Eski `seal.png` saqlangan. Zaxira: ~/navdu-backup-20261203-1102-logogacha.tar.gz, obraz navdu-web:logogacha.
- 20261203-1111: oltin logo sinovga qo'yildi, foydalanuvchi yashil logoni tanladi; sayt yashilga qaytarildi. Oltin asl fayl: ~/navdu-hisobot/logo/logo-oltin-asl.webp.

## Seans yakuni (2026-12-03)
- Qisqa bayon: `~/navdu-sessiya-arxivi/2026-12-03-dasturlar-filtr-logo-lola.md` (jarvis.nspi.uz ishlari ham shunda).
