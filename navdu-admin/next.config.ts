import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp"],
  async rewrites() {
    // Sayt suratlari (/img, /nsu, /files ...) navdu-web dan olinadi. Build vaqtida hisoblanadi:
    // Docker'da SITE_INTERNAL_ORIGIN=http://web:3000 (konteynerlar tarmog'i), lokal — http://localhost:3060.
    const site = (process.env.SITE_INTERNAL_ORIGIN || process.env.SITE_ASSET_ORIGIN || "http://localhost:3060").replace(/\/$/, "");
    return [
      { source: "/uploads/:path*", destination: "/api/v1/public/files/:path*" },
      ...["img", "nsu", "files", "art", "tg"].map((dir) => ({ source: `/${dir}/:path*`, destination: `${site}/${dir}/:path*` })),
    ];
  },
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
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    const base = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      ...(process.env.COOKIE_SECURE !== "0" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
    ];
    return [
      {
        source: "/api/v1/public/:path*",
        headers: [...base, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }],
      },
      {
        source: "/((?!api/v1/public/).*)",
        headers: [...base, { key: "Content-Security-Policy", value: csp }, { key: "Cross-Origin-Resource-Policy", value: "same-origin" }],
      },
    ];
  },
};

export default nextConfig;
