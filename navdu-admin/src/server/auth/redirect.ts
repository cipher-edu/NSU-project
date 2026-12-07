/**
 * Login'dan keyingi `next` yo'lini tozalash (S1-09, S2-03). Faqat shu origin ichidagi yo'l:
 * boshqaruv belgilari (C0/DEL), teskari slash, "//", sxemalar rad etiladi; /login va /api ga qaytmaydi.
 */
const BAD = /[\u0000-\u001F\u007F\\]/;

export function safeNextPath(v: unknown, fallback = "/"): string {
  if (typeof v !== "string" || v.length === 0 || v.length > 500) return fallback;
  if (!v.startsWith("/") || v.startsWith("//") || BAD.test(v)) return fallback;
  let decoded = v;
  try {
    decoded = decodeURIComponent(v);
  } catch {
    return fallback;
  }
  // Kodlangan "//", "/\" yoki boshqaruv belgilari ham rad.
  if (decoded.startsWith("//") || BAD.test(decoded)) return fallback;
  let u: URL;
  try {
    u = new URL(v, "http://internal.invalid");
  } catch {
    return fallback;
  }
  if (u.origin !== "http://internal.invalid") return fallback;
  const path = u.pathname + u.search + u.hash;
  if (path.startsWith("//")) return fallback;
  if (u.pathname === "/login" || u.pathname.startsWith("/login/") || u.pathname === "/api" || u.pathname.startsWith("/api/")) return fallback;
  return path;
}
