/** Klient tomondagi forma sxemalari uchun yordamchilar (asosiy validatsiya baribir serverda). */
import { z } from "zod";

export const zI18nReq = (max = 2000) =>
  z.object({
    uz: z.string().trim().min(1, "O'zbekcha matn majburiy").max(max, `Ko'pi bilan ${max} belgi`),
    ru: z.string().max(max, `Ko'pi bilan ${max} belgi`),
    en: z.string().max(max, `Ko'pi bilan ${max} belgi`),
  });
export const zI18nOpt = (max = 5000) =>
  z
    .object({ uz: z.string().max(max), ru: z.string().max(max), en: z.string().max(max) })
    .nullable()
    .optional();
export const zSlugUi = z
  .string({ error: "Majburiy" })
  .trim()
  .min(1, "Majburiy")
  .max(120)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i, "Faqat lotin harflari, raqam, '-' va '_'");
/** Majburiy narx: bo'sh → "Narxni kiriting" (hech qachon 0 emas), 1 … 100 000 000 so'm. */
export const zMoneyUi = z.number({ error: "Narxni kiriting" }).int("Butun son").min(1, "Narx 0 dan katta bo'lsin").max(100_000_000, "Ko'pi bilan 100 000 000 so'm");
/** Ixtiyoriy narx: bo'sh = null ("narx ko'rsatilmaydi"/"kelishiladi"), lekin 0 emas. */
export const zMoneyOpt = zMoneyUi.nullable().optional();
export const zReq = (max = 200) => z.string({ error: "Majburiy" }).trim().min(1, "Majburiy").max(max, `Ko'pi bilan ${max} belgi`);
export const zPathOpt = z
  .string()
  .regex(/^(\/|https:\/\/)/, "'/' yoki 'https://' bilan boshlansin")
  .nullable()
  .optional();
export const i18nEmpty = () => ({ uz: "", ru: "", en: "" });
