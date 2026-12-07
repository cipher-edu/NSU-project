/**
 * Edge middleware: birinchi himoya qatlami (DB'siz — faqat cookie mavjudligi/formati va Origin).
 * Haqiqiy sessiya tekshiruvi serverda: requireUser()/requirePageUser()/requirePermission().
 *
 * - Ochiq: /login, /api/v1/public/*, /api/health, /_next/*, statik fayllar.
 * - /api/** (boshqalari): sessiya cookie'si yo'q → 401 JSON; o'zgartiruvchi metodlarda Origin tekshiruvi → 403 JSON.
 * - Qolgan sahifalar: cookie yo'q → 302 /login?next=<yo'l>.
 */
import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_PATH, SESSION_COOKIE, SESSION_TOKEN_RE } from "./server/auth/constants";
import { adminOriginAllowed } from "./server/security/ip";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isPublicPath(p: string): boolean {
  return (
    p === LOGIN_PATH ||
    p.startsWith(`${LOGIN_PATH}/`) ||
    p === "/api/v1/public" ||
    p.startsWith("/api/v1/public/") ||
    p === "/api/health"
  );
}

/** A1-02: har bir middleware javobida X-Request-Id (kelgan qiymat xavfsiz bo'lsa — o'sha, aks holda yangi UUID). */
function requestId(req: NextRequest): string {
  const inc = process.env.TRUST_PROXY === "1" ? req.headers.get("x-request-id") : null;
  return inc && /^[A-Za-z0-9._-]{8,100}$/.test(inc) ? inc : crypto.randomUUID();
}

function jsonError(req: NextRequest, status: 401 | 403, code: "UNAUTHORIZED" | "FORBIDDEN", message: string) {
  const id = requestId(req);
  return NextResponse.json(
    { error: { code, message, requestId: id } },
    { status, headers: { "Cache-Control": "no-store", "X-Request-Id": id } },
  );
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const isPublicApi = pathname === "/api/v1/public" || pathname.startsWith("/api/v1/public/") || pathname === "/api/health";
  if (isPublicApi) return NextResponse.next();

  // CSRF / Origin check on ALL non-safe admin requests (both /api/* and page Server Actions including /login).
  if (!SAFE_METHODS.has(req.method) && !adminOriginAllowed(req.headers, req.url)) {
    return jsonError(req, 403, "FORBIDDEN", "Origin tekshiruvidan o'tmadi");
  }

  if (isPublicPath(pathname)) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const hasSession = !!token && SESSION_TOKEN_RE.test(token);

  if (pathname.startsWith("/api/")) {
    if (!hasSession) return jsonError(req, 401, "UNAUTHORIZED", "Avval tizimga kiring");
    return NextResponse.next();
  }

  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    const next = pathname + search;
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    // _next, favicon va kengaytmali statik fayllardan tashqari hamma narsa.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|css|js|map|txt|woff2?)$).*)",
  ],
};
