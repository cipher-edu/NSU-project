// POST /api/apply — saytdagi ariza formasi (ContactForm) → admin `POST /api/v1/public/leads` (server proksi).
// Mijoz IP'si X-Forwarded-For bilan uzatiladi (admin: TRUST_PROXY=1). Fayl nomi `route.api.ts` — STATIC_EXPORT=1 da yo'q.
import { adminBase, clientIp, jsonError, readTextLimited, sameOriginAllowed } from "@/lib/proxy";

export const dynamic = "force-dynamic";

const MAX = 16 * 1024;

export async function POST(req: Request) {
  const base = adminBase();
  if (!base) return jsonError(503, "NOT_CONFIGURED", "Ariza qabul qilish xizmati sozlanmagan");
  if (!sameOriginAllowed(req)) return jsonError(403, "FORBIDDEN", "Origin tekshiruvidan o'tmadi");
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return jsonError(415, "UNSUPPORTED", "JSON kutilgan");
  const read = await readTextLimited(req, MAX);
  if (!read.ok) return jsonError(413, "TOO_LARGE", "So'rov juda katta");
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(read.text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError(400, "VALIDATION", "Noto'g'ri JSON");
  }
  // Faqat shartnomadagi maydonlar uzatiladi.
  const pick = ["kind", "name", "phone", "email", "level", "subject", "message", "lang", "sourcePath", "website"] as const;
  const payload = Object.fromEntries(pick.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));
  if (payload.kind !== "contact") payload.kind = "admission";

  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  const ip = clientIp(req);
  if (ip) headers["x-forwarded-for"] = ip;
  const ua = req.headers.get("user-agent");
  if (ua) headers["user-agent"] = ua.slice(0, 400);
  const idem = req.headers.get("idempotency-key");
  if (idem && /^[\w-]{8,100}$/.test(idem)) headers["idempotency-key"] = idem;

  try {
    const res = await fetch(`${base}/api/v1/public/leads`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    return new Response(text || "{}", {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" },
    });
  } catch (e) {
    console.warn("[apply]", e instanceof Error ? e.message : e);
    return jsonError(502, "UPSTREAM", "Ariza xizmati vaqtincha ishlamayapti");
  }
}
