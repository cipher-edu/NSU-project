/** IP aniqlash va Origin tekshiruvi. Node importlari yo'q — middleware (Edge) ham ishlatadi. */
import { escapeSample } from "./sanitize";

type HeaderBag = { get(name: string): string | null };

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** Haqiqiy IPv4/IPv6 manzilmi (Edge'da ham ishlaydi — node:net yo'q). */
export function isValidIp(s: string): boolean {
  if (typeof s !== "string" || s.length === 0 || s.length > 45) return false;
  if (IPV4.test(s)) return true;
  if (!s.includes(":") || !/^[0-9a-fA-F:.]+$/.test(s)) return false;
  try {
    // WHATWG URL IPv6 parser — noto'g'ri manzilda xato beradi.
    new URL(`http://[${s}]/`);
    return true;
  } catch {
    return false;
  }
}

/** @deprecated isValidIp ishlating. */
export const isIpLike = isValidIp;

/** IPv4-mapped IPv6 (::ffff:1.2.3.4) → 1.2.3.4; IPv6 kichik harfda. Noto'g'ri bo'lsa null. */
export function normalizeIp(raw: string | null | undefined): string | null {
  let s = raw?.trim();
  if (!s) return null;
  if (s.startsWith("[") && s.includes("]")) s = s.slice(1, s.indexOf("]"));
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
  if (mapped) s = mapped[1];
  if (!isValidIp(s)) return null;
  return s.includes(":") ? s.toLowerCase() : s;
}

/** Kalit haqiqiy IP mi (fallback "anon:" kaliti emas) — faqat IP'larni bloklaymiz. */
export function isRealIp(key: string): boolean {
  return isValidIp(key);
}

function xffList(h: HeaderBag): string[] {
  return (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** IP aniqlanmasa: so'rovga xos barqaror kalit (UA + til), hech qachon umumiy "local" emas. */
function fallbackKey(h: HeaderBag): string {
  const src = `${h.get("user-agent") ?? ""}|${h.get("accept-language") ?? ""}`;
  let x = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) {
    x ^= src.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return `anon:${x.toString(16).padStart(8, "0")}`;
}

/**
 * Mijoz IP manzili.
 * - TRUST_PROXY=1 (Caddy/nginx ortida): faqat X-Forwarded-For ning o'ngdan TRUST_PROXY_HOPS-chi (standart 1 — eng
 *   o'ngdagi, bizning proksi qo'shgan) qiymati. X-Real-IP va boshqa sarlavhalar e'tiborsiz — faqat
 *   TRUST_PROXY_HEADER=<sarlavha nomi> (proksi uni har doim ustidan yozsa) berilganda o'sha sarlavha o'qiladi.
 * - TRUST_PROXY yo'q (to'g'ridan-to'g'ri ulanish, dev/QA): Next server X-Forwarded-For ni socket manzili bilan to'ldiradi
 *   (mijoz yubormagan bo'lsa) — eng o'ngdagi qiymat olinadi. Mijoz XFF yuborib o'z kalitini tanlashi mumkin (faqat
 *   o'zining limitini chetlab o'tadi, boshqalarni bloklay olmaydi); akkaunt bloklash login bo'yicha ishlaydi.
 *   Production'da TRUST_PROXY=1 majburiy.
 * - IP topilmasa: "anon:<hash>" (UA+til) — umumiy bucket yo'q.
 */
export function ipFromHeaders(h: HeaderBag): string {
  if (process.env.TRUST_PROXY === "1") {
    const header = process.env.TRUST_PROXY_HEADER?.trim().toLowerCase();
    if (header && /^[a-z0-9-]{1,64}$/.test(header)) {
      const v = normalizeIp(h.get(header));
      if (v) return v;
    }
    const list = xffList(h);
    const hops = Math.max(1, Math.min(5, Number(process.env.TRUST_PROXY_HOPS) || 1));
    const v = normalizeIp(list[list.length - hops]);
    if (v) return v;
    return fallbackKey(h);
  }
  if (process.env.NODE_ENV === "production") return fallbackKey(h);
  const list = xffList(h);
  return normalizeIp(list[list.length - 1]) ?? fallbackKey(h);
}

export function clientIp(req: Request): string {
  return ipFromHeaders(req.headers);
}

/** Ommaviy API uchun ruxsat etilgan sayt manzillari (SITE_ORIGINS, vergul bilan). */
export function allowedOrigins(): Set<string> {
  const list = ["https://nsuni.uz", "https://www.nsuni.uz"];
  const extra = [process.env.NEXT_PUBLIC_SITE_URL, ...(process.env.SITE_ORIGINS ?? "").split(",")];
  for (const raw of extra) {
    const v = raw?.trim();
    if (!v) continue;
    try {
      list.push(new URL(v).origin);
    } catch {
      /* noto'g'ri qiymatni e'tiborsiz qoldiramiz */
    }
  }
  if (process.env.NODE_ENV !== "production") list.push("http://localhost:3060", "http://127.0.0.1:3060", "http://localhost:3000", "http://127.0.0.1:3000");
  return new Set(list);
}

/** Ommaviy POST: Origin bor va ruxsat ro'yxatida yo'q bo'lsa (yoki brauzer cross-site deb belgilasa) — rad. */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) return allowedOrigins().has(origin);
  return req.headers.get("sec-fetch-site") !== "cross-site";
}

/** Admin paneli manzillari: so'rovning o'z host'i + ADMIN_ORIGINS (vergul bilan). */
export function adminOrigins(h: HeaderBag, requestUrl: string): Set<string> {
  const set = new Set<string>();
  try {
    set.add(new URL(requestUrl).origin);
  } catch {
    /* */
  }
  const explicitOrigins = (process.env.ADMIN_ORIGINS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  for (const v of explicitOrigins) {
    try {
      set.add(new URL(v).origin);
    } catch {
      /* */
    }
  }
  // In production with explicit ADMIN_ORIGINS, do not dynamically trust X-Forwarded-Host.
  const allowForwardedHost = process.env.TRUST_PROXY === "1" && !(process.env.NODE_ENV === "production" && explicitOrigins.length > 0);
  const host = (allowForwardedHost && h.get("x-forwarded-host")) || h.get("host");
  if (host) {
    const proto =
      (process.env.TRUST_PROXY === "1" && h.get("x-forwarded-proto")?.split(",")[0]?.trim()) ||
      (() => {
        try {
          return new URL(requestUrl).protocol.replace(":", "");
        } catch {
          return "https";
        }
      })();
    set.add(`${proto}://${host}`);
  }
  return set;
}

/**
 * Admin API'ga o'zgartiruvchi so'rov: Origin majburiy va admin manzillaridan biri bo'lishi kerak.
 * Origin yo'q bo'lsa faqat Sec-Fetch-Site: same-origin qabul qilinadi.
 */
export function adminOriginAllowed(h: HeaderBag, requestUrl: string): boolean {
  const origin = h.get("origin");
  if (origin) return origin !== "null" && adminOrigins(h, requestUrl).has(origin);
  return h.get("sec-fetch-site") === "same-origin";
}

export type RequestMeta = { ip: string; userAgent: string; origin: string; path: string };

export function requestMeta(req: Request, ip = clientIp(req)): RequestMeta {
  let path = "";
  try {
    path = new URL(req.url).pathname;
  } catch {
    /* */
  }
  return {
    ip,
    userAgent: escapeSample(req.headers.get("user-agent") ?? "", 160),
    origin: escapeSample(req.headers.get("origin") ?? "", 120),
    path: escapeSample(path, 120),
  };
}
