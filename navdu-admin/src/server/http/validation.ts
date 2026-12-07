import { z } from "zod";
import { PayloadTooLargeError, UnsupportedMediaTypeError, ValidationError, type FieldErrors } from "./errors";

/* A2-05: all validation messages in Uzbek (global zod config: friendly overrides + zod's uz locale fallback). */
type Iss = { code?: string; input?: unknown; expected?: string; minimum?: unknown; maximum?: unknown; origin?: string; format?: string; inclusive?: boolean };
function uzMessage(iss: Iss): string | undefined {
  switch (iss.code) {
    case "invalid_type":
      if (iss.input === undefined || iss.input === null) return "Majburiy maydon";
      if (iss.expected === "int") return "Butun son bo'lishi kerak";
      if (iss.expected === "number") return "Son bo'lishi kerak";
      if (iss.expected === "string") return "Matn bo'lishi kerak";
      if (iss.expected === "boolean") return "Ha/yo'q qiymati bo'lishi kerak";
      if (iss.expected === "array") return "Ro'yxat bo'lishi kerak";
      if (iss.expected === "object") return "Obyekt bo'lishi kerak";
      return "Qiymat turi noto'g'ri";
    case "too_small":
      if (iss.origin === "string") return Number(iss.minimum) <= 1 ? "Majburiy maydon" : `Kamida ${iss.minimum} ta belgi`;
      if (iss.origin === "array" || iss.origin === "set") return `Kamida ${iss.minimum} ta element`;
      return `Kamida ${iss.minimum}${iss.inclusive === false ? " dan katta" : ""}`;
    case "too_big":
      if (iss.origin === "string") return `Ko'pi bilan ${iss.maximum} ta belgi`;
      if (iss.origin === "array" || iss.origin === "set") return `Ko'pi bilan ${iss.maximum} ta element`;
      return `Ko'pi bilan ${iss.maximum}`;
    case "invalid_format":
      if (iss.format === "date") return "Sana formati: YYYY-MM-DD";
      if (iss.format === "datetime") return "Sana-vaqt formati noto'g'ri (ISO 8601)";
      if (iss.format === "url") return "Havola noto'g'ri";
      if (iss.format === "email") return "Email noto'g'ri";
      return "Format noto'g'ri";
    case "invalid_value":
      return "Ruxsat etilmagan qiymat";
    case "unrecognized_keys":
      return "Noma'lum maydon";
    case "invalid_union":
      return "Qiymat noto'g'ri";
    default:
      return undefined;
  }
}
z.config({ ...z.locales.uz(), customError: (iss) => uzMessage(iss as unknown as Iss) });

/** Phone: 9–15 digits (formatting chars allowed). `phoneDigits` → digits only, for search/dedupe. */
export const phoneDigits = (s: string) => s.replace(/\D/g, "");

/** zod issues → `{ "items.0.qty": "message" }` (first message per path). */
export function zodFieldErrors(error: z.ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

/** Validates arbitrary input (Server Actions, services). Throws ValidationError with field errors. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new ValidationError("Ma'lumotlar noto'g'ri", zodFieldErrors(r.error));
  return r.data;
}

export const DEFAULT_MAX_BODY = 64 * 1024;

/** Reads raw JSON (size-limited, content-type checked) without schema validation. */
export async function readJson(req: Request, opts: { maxBytes?: number } = {}): Promise<unknown> {
  const max = opts.maxBytes ?? DEFAULT_MAX_BODY;
  const ct = req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(ct)) throw new UnsupportedMediaTypeError("Content-Type application/json bo'lishi kerak");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > max) throw new PayloadTooLargeError();
  const text = await readTextLimited(req, max);
  if (!text.trim()) throw new ValidationError("So'rov tanasi bo'sh");
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError("JSON noto'g'ri");
  }
}

/** Reads an optional JSON body safely (works with Transfer-Encoding: chunked / HTTP/2 where Content-Length is omitted). */
export async function readOptionalJson(req: Request, opts: { maxBytes?: number } = {}): Promise<unknown> {
  const max = opts.maxBytes ?? DEFAULT_MAX_BODY;
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > max) throw new PayloadTooLargeError();
  const bytes = await readBytesLimited(req, max);
  if (bytes.byteLength === 0) return {};
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!text.trim()) return {};
  const ct = req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(ct)) throw new UnsupportedMediaTypeError("Content-Type application/json bo'lishi kerak");
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError("JSON noto'g'ri");
  }
}

/** Reads + validates a JSON body with zod. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S, opts: { maxBytes?: number } = {}): Promise<z.output<S>> {
  return parseInput(schema, await readJson(req, opts));
}

async function readTextLimited(req: Request, max: number): Promise<string> {
  return new TextDecoder("utf-8", { fatal: false }).decode(await readBytesLimited(req, max));
}

/** Reads the raw body, aborting with 413 as soon as `max` bytes are exceeded (works for chunked bodies). */
export async function readBytesLimited(req: Request, max: number): Promise<Uint8Array> {
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return buf;
}

/** Common zod building blocks shared by services. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const zId = z.string().regex(UUID_RE, "Identifikator noto'g'ri");
export const zVersion = z.coerce.number().int().min(0);
export const zMoney = z.number().int().min(0).max(1_000_000_000);
export const zI18n = z.object({
  uz: z.string().trim().min(1, "O'zbekcha matn majburiy").max(5000),
  ru: z.string().trim().max(5000).default(""),
  en: z.string().trim().max(5000).default(""),
});
export const zI18nOptional = z.object({
  uz: z.string().trim().max(5000).default(""),
  ru: z.string().trim().max(5000).default(""),
  en: z.string().trim().max(5000).default(""),
});
export const zSlug = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Faqat kichik lotin harflari, raqam va '-'");
export const zPhone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, "Telefon raqam noto'g'ri");
