/** Shared zod building blocks for entity inputs. NOTE: no top-level `.default()` (zod 4 `.partial()` would re-apply defaults on PATCH). */
import { z } from "zod";
import { zId } from "../http/validation";
import { sanitizeHtml } from "../security/html";

export { zId };

const lang = (max: number) => z.string().trim().max(max);

/** {uz,ru,en}: uz required. */
export const i18n = (max = 2000) =>
  z.object({ uz: z.string().trim().min(1, "O'zbekcha matn majburiy").max(max), ru: lang(max).default(""), en: lang(max).default("") });
/** {uz,ru,en}: all optional (empty strings allowed). */
export const i18nAny = (max = 5000) => z.object({ uz: lang(max).default(""), ru: lang(max).default(""), en: lang(max).default("") });
/** {uz,ru,en} | null (nullable column). */
export const i18nOpt = (max = 5000) => i18nAny(max).nullable();

/* ───────── URL safety ───────── */

/** C0/C1 controls, soft hyphen, zero-width, bidi, line/para separators, BOM — browsers strip some of these inside schemes. */
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;
const HIDDEN_G = new RegExp(HIDDEN.source, "g");

/**
 * Site asset prefixes: `/img/…`, `/nsu/…`, `/files/…`, `/art/…`, `/tg/…` (navdu-web `public/`) and `/uploads/…` (admin uploads,
 * proxied by the site). The admin's next.config rewrites the same prefixes for previews.
 */
export const ASSET_PREFIXES = ["/img/", "/nsu/", "/files/", "/uploads/", "/art/", "/tg/"] as const;

export type UrlKind = "href" | "image" | "https";

/**
 * Returns an Uzbek error message or null. Allowlist, not denylist:
 *  - href: relative "/path" (not "//"), "#anchor", http(s), mailto, tel;
 *  - image (image/file path): one of ASSET_PREFIXES, or any https URL (external PDFs/images, e.g. nsuz.uz);
 *  - https: absolute https URL;
 *  - everything else (javascript:, data:, vbscript:, file:, …) rejected — parsed with new URL() after hidden-char check.
 */
export function urlError(value: string, kind: UrlKind): string | null {
  const v = value.trim();
  if (!v) return null;
  if (HIDDEN.test(v)) return "Havolada ruxsat etilmagan (yashirin) belgilar bor";
  if (v.includes("\\")) return "Havolada '\\' bo'lishi mumkin emas";
  if (v.startsWith("/")) {
    if (v.startsWith("//")) return "Havola '//' bilan boshlanmasin";
    if (/\s|[<>"'`]/.test(v)) return "Yo'lda bo'sh joy yoki maxsus belgilar bo'lmasin";
    if (/(^|\/)\.\.(\/|$)/.test(v)) return "Yo'lda '..' bo'lmasin";
    if (kind === "image" && !ASSET_PREFIXES.some((p) => v.startsWith(p))) return `Yo'l ${ASSET_PREFIXES.join(", ")} bilan boshlanishi kerak`;
    if (kind === "https") return "Havola 'https://' bilan boshlanishi kerak";
    return null;
  }
  if (kind === "href" && v.startsWith("#")) return /^#[\w-]*$/.test(v) ? null : "Langar havola noto'g'ri";
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return kind === "href" ? "Havola '/', 'https://', 'tel:' yoki 'mailto:' bilan boshlanishi kerak" : "Yo'l '/img/…', '/uploads/…' yoki 'https://' bilan boshlanishi kerak";
  }
  const proto = u.protocol.toLowerCase();
  if (kind === "href" && proto === "tel:") return /^tel:\+?[0-9 ()-]{3,20}$/i.test(v) ? null : "Telefon havolasi noto'g'ri";
  if (kind === "href" && proto === "mailto:") return /^mailto:[^\s<>"'`]+@[^\s<>"'`]+$/i.test(v) ? null : "Email havolasi noto'g'ri";
  const allowed = kind === "href" ? ["http:", "https:"] : ["https:"];
  if (!allowed.includes(proto)) return kind === "href" ? "Faqat http(s), tel:, mailto: yoki '/' havolalar" : "Faqat 'https://' yoki sayt yo'llari";
  if (!u.hostname || u.username || u.password) return "Havola noto'g'ri";
  if (/\s|[<>"'`]/.test(v)) return "Havolada bo'sh joy yoki maxsus belgilar bo'lmasin";
  return null;
}

/** Strips hidden chars and checks for dangerous schemes or protocol-relative URLs. */
export function looksLikeScriptUrl(value: string): boolean {
  const n = value.replace(HIDDEN_G, "").replace(/\s/g, "").toLowerCase();
  return /^(javascript|vbscript|livescript|data|file):/.test(n) || /^[/\\]{2}/.test(n);
}

const urlField = (kind: UrlKind) =>
  z
    .string()
    .trim()
    .max(1000)
    .superRefine((v, ctx) => {
      const e = urlError(v, kind);
      if (e) ctx.addIssue({ code: "custom", message: e });
    });

/** Image/file path: "/img/x.jpg", "/nsu/…", "/files/…", "/uploads/…", "/art/…", "/tg/…" or any https URL. */
export const zPath = urlField("image");
/** Link: "/path", http(s), tel:, mailto:, "#anchor". */
export const zHref = urlField("href");
/** Absolute https URL (any host). */
export const zHttpsUrl = urlField("https").refine((v) => v === "" || v.startsWith("https://"), "Havola 'https://' bilan boshlanishi kerak");

/** Sanitized HTML (see security/html.ts): scripts, on* handlers, javascript: URLs are removed on save. */
export const zHtml = (max = 500_000) => z.string().max(max).transform((v) => sanitizeHtml(v));
/** {uz,ru,en} of sanitized HTML. */
export const i18nHtml = (max = 500_000) => z.object({ uz: zHtml(max).default(""), ru: zHtml(max).default(""), en: zHtml(max).default("") });

export const zSlug = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i, "Faqat lotin harflari, raqam, '-' va '_'");
export const zText = (max = 200) => z.string().trim().max(max);
export const zTextReq = (max = 200) => z.string().trim().min(1, "Majburiy").max(max);
export const zSort = z.number().int().min(0).max(1_000_000);
export const zTags = z.array(z.string().trim().min(1).max(80)).max(50);
/** Phone with 9–15 digits (spaces, (), -, leading + allowed). */
export const zPhone = z
  .string()
  .trim()
  .max(25, "Telefon raqam juda uzun")
  .regex(/^\+?[0-9 ()-]+$/, "Telefon raqamda faqat raqam, bo'sh joy, (), - va + bo'lishi mumkin")
  .refine((v) => {
    const n = v.replace(/\D/g, "").length;
    return n >= 9 && n <= 15;
  }, "Telefon raqamda 9–15 ta raqam bo'lishi kerak");
