# navdu-web — Navoiy davlat universiteti sayti

## Admin panel bilan ishlash (2026-12)
- Kontent (menyu, sahifalar, yangiliklar, dasturlar, interfeys matnlari, aloqa, bosh sahifa bo'limlari) `navdu-admin` dan olinadi: `src/lib/cms.ts`.
- Env (faqat runtime, server ichida):
  - `ADMIN_API_URL` — masalan `http://admin:3100`. Bo'sh yoki API ishlamasa — `src/content/*.json`, `src/content/programs/*.json`, `i18n/**` zaxira sifatida ishlatiladi (shu fayllarni o'chirmang).
  - `REVALIDATE_SECRET` — admin `SITE_REVALIDATE_URL=http://web:3000/api/revalidate` ga `POST {"secret": "..."}` yuboradi.
- Kesh: fetch `tags: ["cms"]`, `revalidate: 300`; sahifalar ISR (5 daqiqa) yoki `/api/revalidate` bilan yangilanadi.
- Admin'da yangi qo'shilgan sahifa/yangilik so'rov paytida quriladi (`dynamicParams` standart — true); noma'lum yo'l 404.
- `POST /api/apply` — ariza formasi → admin `POST /api/v1/public/leads` (IP `X-Forwarded-For` bilan; admin'da `TRUST_PROXY=1`).
- `GET /uploads/<fayl>` — admin'da yuklangan fayllar proksisi.
- Build (`npm run build`, Docker) API'siz o'tadi — zaxira JSON bilan.
- `STATIC_EXPORT=1` (cPanel): API ishlatilmaydi (zaxira JSON), `route.api.ts` marshrutlari (`/api/*`, `/uploads/*`) qo'shilmaydi, ariza formasi xatoda mailto havolasini ko'rsatadi, admin'da keyin qo'shilgan sahifalar faqat qayta eksportdan keyin chiqadi.
- Telegram skriptlari (`scripts/telegram/*`, cron) o'chirilmagan, lekin endi ishlatilmaydi: yangiliklar faqat admin orqali.

---

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
