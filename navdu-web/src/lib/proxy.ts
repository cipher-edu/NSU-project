// Route handler'lar uchun admin API manzili, mijoz IP'si, Origin tekshiruvi va xavfsiz body o'qish (faqat serverda).
export const adminBase = () => (process.env.ADMIN_API_URL ?? "").trim().replace(/\/+$/, "");

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

function isValidIp(s: string): boolean {
  if (!s || s.length > 45) return false;
  if (IPV4.test(s)) return true;
  if (!s.includes(":") || !/^[0-9a-fA-F:.]+$/.test(s)) return false;
  try {
    new URL(`http://[${s}]/`);
    return true;
  } catch {
    return false;
  }
}

function normalizeIp(raw: string | null | undefined): string | null {
  let s = raw?.trim();
  if (!s) return null;
  if (s.startsWith("[") && s.includes("]")) s = s.slice(1, s.indexOf("]"));
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
  if (mapped) s = mapped[1];
  if (!isValidIp(s)) return null;
  return s.includes(":") ? s.toLowerCase() : s;
}

/**
 * Mijoz IP'si: faqat TRUST_PROXY=1 bo'lganda ishonchli proksi sarlavhasidan o'qiladi:
 * - TRUST_PROXY_HEADER berilsa (nginx ustidan yozadigan sarlavha, masalan x-real-ip) — o'sha;
 * - aks holda X-Forwarded-For ning o'ngdan TRUST_PROXY_HOPS-chi qiymati (standart 1 — eng o'ngdagi).
 * TRUST_PROXY=1 bo'lmaganda sarlavhalarga ishonilmaydi (IP spoofing oldini olish).
 */
export function clientIp(req: Request): string | null {
  if (process.env.TRUST_PROXY !== "1") return null;
  const header = process.env.TRUST_PROXY_HEADER?.trim().toLowerCase();
  if (header && /^[a-z0-9-]{1,64}$/.test(header)) {
    const v = normalizeIp(req.headers.get(header));
    if (v) return v;
  }
  const list = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const hops = Math.max(1, Math.min(5, Number(process.env.TRUST_PROXY_HOPS) || 1));
  return normalizeIp(list[list.length - hops]);
}

/** Ommaviy POST (/api/apply) uchun same-origin tekshiruvi. */
export function sameOriginAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) {
    if (origin === "null") return false;
    const allowed = new Set<string>();
    try {
      allowed.add(new URL(req.url).origin);
    } catch {
      /* */
    }
    const host = (process.env.TRUST_PROXY === "1" && req.headers.get("x-forwarded-host")) || req.headers.get("host");
    if (host) {
      const proto = (process.env.TRUST_PROXY === "1" && req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()) || "https";
      allowed.add(`${proto}://${host}`);
      allowed.add(`http://${host}`);
      allowed.add(`https://${host}`);
    }
    for (const raw of (process.env.SITE_ORIGINS ?? "").split(",")) {
      const v = raw.trim();
      if (!v) continue;
      try {
        allowed.add(new URL(v).origin);
      } catch {
        /* */
      }
    }
    return allowed.has(origin);
  }
  return req.headers.get("sec-fetch-site") !== "cross-site";
}

/** Oqim orqali qat'iy UTF-8 bayt cheklovi bilan matn o'qish (OOM DoS himoyasi). */
export async function readTextLimited(req: Request, maxBytes: number): Promise<{ ok: true; text: string } | { ok: false }> {
  const cl = Number(req.headers.get("content-length"));
  if (Number.isFinite(cl) && cl > maxBytes) return { ok: false };
  if (!req.body) return { ok: true, text: "" };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
}

export const jsonError = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });
