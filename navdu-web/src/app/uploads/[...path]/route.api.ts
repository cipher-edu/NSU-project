// GET /uploads/<fayl> — admin'da yuklangan fayllar: admin `/api/v1/public/files/<fayl>` proksisi.
// Fayl nomi `route.api.ts` — STATIC_EXPORT=1 da (cPanel) marshrut yo'q.
import { adminBase, jsonError } from "@/lib/proxy";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ path: string[] }> };

const PASS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "cache-control"];
const UPLOAD_KEY_RE = /^(\d{4})\/(0[1-9]|1[0-2])\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(-thumb)?\.(jpg|png|webp|avif)$/;

export async function GET(req: Request, { params }: Ctx) {
  const base = adminBase();
  const { path } = await params;
  if (!base) return jsonError(404, "NOT_FOUND", "Fayl topilmadi");
  const key = Array.isArray(path) ? path.join("/") : "";
  if (path?.length !== 3 || !UPLOAD_KEY_RE.test(key)) {
    return jsonError(400, "VALIDATION", "Noto'g'ri yo'l");
  }
  const headers: Record<string, string> = {};
  for (const h of ["if-none-match", "if-modified-since", "range"]) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  // Timeout faqat ulanish/TTFB uchun; javob sarlavhalari kelgach bekor qilinadi (sekin ulanishda stream uzilmasligi uchun).
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15_000);
  try {
    const res = await fetch(`${base}/api/v1/public/files/${key}`, {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: ac.signal,
    });
    clearTimeout(timer);
    const out = new Headers();
    for (const h of PASS) {
      const v = res.headers.get(h);
      if (v) out.set(h, v);
    }
    if (!out.has("cache-control") && res.ok) out.set("cache-control", "public, max-age=86400");
    out.set("x-content-type-options", "nosniff");
    out.set("content-security-policy", "default-src 'none'; sandbox");
    return new Response(res.status === 304 ? null : res.body, { status: res.status, headers: out });
  } catch (e) {
    clearTimeout(timer);
    console.warn("[uploads]", e instanceof Error ? e.message : e);
    return jsonError(502, "UPSTREAM", "Fayl xizmati vaqtincha ishlamayapti");
  }
}
