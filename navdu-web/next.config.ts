import type { NextConfig } from "next";

// STATIC_EXPORT=1 — cPanel uchun statik fayllar (scripts/cpanel/release.sh); aks holda Docker build.
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  output: staticExport ? "export" : "standalone",
  // Server marshrutlari (`route.api.ts`: /api/revalidate, /api/apply, /uploads/...) faqat Node server rejimida.
  // Statik eksportda ular qo'shilmaydi: kontent zaxira JSON'dan, ariza formasi mailto zaxirasiga o'tadi.
  pageExtensions: staticExport ? ["tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js", "api.ts"],
  trailingSlash: staticExport,
  // Statik eksportda til bosh sahifasi "/ru/" ko'rinishida (src/lib/i18n.ts).
  env: { NEXT_PUBLIC_HOME_SLASH: staticExport ? "/" : "" },
  // O'zbekcha va /ru, /en uchun alohida ildiz layoutlar bor, shuning uchun 404 umumiy.
  experimental: { globalNotFound: true },
  ...(!staticExport
    ? {
        async headers() {
          // React dev rejimida eval() ishlatadi (callstack tiklash); production'da eval yo'q — CSP qattiq qoladi.
          const dev = process.env.NODE_ENV !== "production";
          const csp = [
            "default-src 'self'",
            `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "frame-src https://yandex.uz https://yandex.ru https://maps.yandex.ru https://www.youtube.com https://youtube.com",
            "frame-ancestors 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self' mailto:",
          ].join("; ");
          return [
            {
              source: "/((?!uploads/).*)",
              headers: [
                { key: "X-Frame-Options", value: "SAMEORIGIN" },
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
                { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), xr-spatial-tracking=(self)" },
                { key: "Content-Security-Policy", value: csp },
              ],
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
