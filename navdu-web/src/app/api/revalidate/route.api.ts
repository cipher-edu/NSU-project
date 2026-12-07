// POST /api/revalidate  { "secret": "<REVALIDATE_SECRET>" }
// Admin panel har bir kontent o'zgarishidan keyin chaqiradi (SITE_REVALIDATE_URL). Kesh tozalanadi, sahifalar
// keyingi so'rovda admin API'dan qayta quriladi.
// Fayl nomi `route.api.ts`: STATIC_EXPORT=1 da (next.config.ts pageExtensions) marshrut sifatida qo'shilmaydi.
import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { clearCmsMemory } from "@/lib/cms";
import { clientIp, jsonError, readTextLimited } from "@/lib/proxy";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024;
const FAIL_WINDOW_MS = 60_000;
const FAIL_MAX = 20;
const g = globalThis as typeof globalThis & { __navduRevalFails?: Map<string, number[]> };
const fails: Map<string, number[]> = (g.__navduRevalFails ??= new Map<string, number[]>());

function hitFailLimit(key: string): boolean {
  const now = Date.now();
  const arr = (fails.get(key) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
  if (arr.length >= FAIL_MAX) return true;
  arr.push(now);
  fails.set(key, arr);
  if (fails.size > 1000) fails.clear();
  return false;
}

const digest = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export async function POST(req: Request) {
  const secret = (process.env.REVALIDATE_SECRET ?? "").trim();
  if (!secret) return jsonError(503, "NOT_CONFIGURED", "REVALIDATE_SECRET sozlanmagan");
  const key = clientIp(req) ?? "direct";
  const now = Date.now();
  if ((fails.get(key) ?? []).filter((t) => now - t < FAIL_WINDOW_MS).length >= FAIL_MAX) {
    return jsonError(429, "RATE_LIMIT", "Juda ko'p noto'g'ri urinish");
  }
  let given = req.headers.get("x-revalidate-secret") ?? "";
  if (!given) {
    const read = await readTextLimited(req, MAX_BYTES);
    if (!read.ok) return jsonError(413, "TOO_LARGE", "So'rov juda katta");
    try {
      const body = JSON.parse(read.text) as { secret?: unknown } | null;
      given = typeof body?.secret === "string" ? body.secret : "";
    } catch {
      given = "";
    }
  }
  if (!given || !same(given, secret)) {
    hitFailLimit(key);
    return jsonError(401, "UNAUTHORIZED", "Noto'g'ri secret");
  }

  clearCmsMemory();
  // Tashqi xizmatdan chaqiriladi (Server Action emas) — ma'lumot darhol eskirgan deb belgilanadi.
  revalidateTag("cms", { expire: 0 });
  // Build vaqtida zaxira JSON bilan qurilgan sahifalarda "cms" tegi yo'q — hammasi yo'l bo'yicha ham tozalanadi.
  revalidatePath("/", "layout");
  return Response.json({ revalidated: true, now: Date.now() }, { headers: { "cache-control": "no-store" } });
}
