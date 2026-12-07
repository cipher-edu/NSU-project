/**
 * zod schemas for site content shapes (identical to navdu-web): PageContent, Block, ProgramContent.
 * HTML fields are sanitized on parse (security/html.ts): `PageContent.html`, every `html` key inside blocks
 * (text, accordion items, tabs …) and `ProgramContent.sections[].html`.
 */
import { z } from "zod";
import { LANGS, type Lang } from "../../db/schema";
import type { Block, PageContent, ProgramContent } from "../../db/schema";
import { sanitizeHtml } from "../security/html";
import { looksLikeScriptUrl, zHtml, zPath } from "./schemas";

/** Block/URL-ish keys that must never carry javascript:/data:/protocol-relative URLs. */
const URL_KEYS = /(href|src|url|image|images|img|photo|file|link|ogImage|poster|logo|avatar)$/i;
const MAX_DEPTH = 8;

/** Deep-cleans a block: sanitizes every `html` string, rejects script URLs, drops functions/undefined. */
function cleanValue(v: unknown, key: string | null, path: string, depth: number, issues: { path: string; message: string }[]): unknown {
  if (depth > MAX_DEPTH) {
    issues.push({ path, message: "Juda chuqur tuzilma" });
    return null;
  }
  if (typeof v === "string") {
    if (key === "html" || (key && /Html$/.test(key))) return sanitizeHtml(v);
    if (key && URL_KEYS.test(key) && looksLikeScriptUrl(v)) issues.push({ path, message: "Xavfli havola (javascript:/data:)" });
    return v.length > 500_000 ? v.slice(0, 500_000) : v;
  }
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean" || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 1000).map((x, i) => cleanValue(x, key, `${path}.${i}`, depth + 1, issues));
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (x === undefined || typeof x === "function") continue;
      out[k] = cleanValue(x, k, `${path}.${k}`, depth + 1, issues);
    }
    return out;
  }
  return null;
}

/** Block: `{ type, id?, hidden?, ...props }` (flat props, as on the site). */
export const zBlock = z
  .looseObject({
    type: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/, "Blok turi noto'g'ri"),
    id: z.string().max(100).optional(),
    hidden: z.boolean().optional(),
  })
  .transform((b, ctx) => {
    const issues: { path: string; message: string }[] = [];
    const out = cleanValue(b, null, "", 0, issues) as Block;
    for (const i of issues) ctx.addIssue({ code: "custom", message: i.message, path: i.path.split(".").filter(Boolean) });
    return out;
  });

const safeHref = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => !looksLikeScriptUrl(v), "Xavfli havola (javascript:/data:)");

export const zPageNav = z.object({
  title: z.string().max(300).default(""),
  items: z.array(z.object({ href: safeHref, label: z.string().max(500) })).max(300).default([]),
});

export const zPageSeo = z.object({
  title: z.string().trim().max(300).optional(),
  description: z.string().trim().max(1000).optional(),
  ogImage: zPath.nullable().optional(),
  noindex: z.boolean().optional(),
});

/** One language of a page (navdu-web `pages.json` element + optional seo). Missing text fields default to "". */
export const zPageContent = z.object({
  title: z.string().max(500).default(""),
  lead: z.string().max(5000).default(""),
  date: z.string().max(100).default(""),
  tag: z.string().max(300).default(""),
  desc: z.string().max(10000).default(""),
  nav: zPageNav.nullable().default(null),
  html: zHtml().default(""),
  blocks: z.array(zBlock).max(300).optional(),
  seo: zPageSeo.optional(),
});

export const emptyPageContent = (): PageContent => ({ title: "", lead: "", date: "", tag: "", desc: "", nav: null, html: "", blocks: [] });

/** Record<Lang, PageContent>: `uz` required, ru/en default to empty content. */
export const zPageContentI18n = z.object({
  uz: zPageContent,
  ru: zPageContent.default(emptyPageContent),
  en: zPageContent.default(emptyPageContent),
});

export const zProgramContent = z.object({
  name: z.string().trim().max(500).default(""),
  meta: z.string().trim().max(1000).default(""),
  title: z.string().trim().max(1000).default(""),
  facts: z.array(z.array(z.string().max(2000)).max(10)).max(100).default([]),
  sections: z
    .array(z.object({ id: z.string().trim().max(100).default(""), title: z.string().max(500).default(""), html: zHtml().default("") }))
    .max(50)
    .default([]),
});

export const emptyProgramContent = (): ProgramContent => ({ name: "", meta: "", title: "", facts: [], sections: [] });

/** Record<Lang, ProgramContent>: uz required (name required), ru/en optional. */
export const zProgramContentI18n = z.object({
  uz: zProgramContent.refine((p) => p.name.trim().length > 0, { message: "O'zbekcha nom majburiy", path: ["name"] }),
  ru: zProgramContent.default(emptyProgramContent),
  en: zProgramContent.default(emptyProgramContent),
});

export { LANGS };
export type { Lang };
