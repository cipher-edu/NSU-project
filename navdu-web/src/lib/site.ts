// Sayt ma'lumotlari turlari (brauzer komponentlari ham import qiladi — shuning uchun faqat `import type`).
// Qiymatlar admin paneldan olinadi: src/lib/cms.ts (`getSite`), zaxira qiymatlar ham o'sha yerda
// (FALLBACK_CONTACT, FALLBACK_HEADER_PHOTOS, FALLBACK_SITE_URL ...).
export type { Contact, HomeData, MenuItem, SiteSeo } from "@/lib/cms";
