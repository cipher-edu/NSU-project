import { createHash } from "node:crypto";

export type PublicCacheOptions = {
  /** browser max-age seconds (default 60) */
  maxAge?: number;
  /** CDN/proxy s-maxage seconds (default 300) */
  sMaxAge?: number;
  /** stale-while-revalidate seconds (default 600) */
  swr?: number;
};

export function publicCacheControl(o: PublicCacheOptions = {}): string {
  return `public, max-age=${o.maxAge ?? 60}, s-maxage=${o.sMaxAge ?? 300}, stale-while-revalidate=${o.swr ?? 600}`;
}

export const NO_STORE = "no-store, private";

export function computeEtag(body: string | Uint8Array): string {
  return `W/"${createHash("sha1").update(body).digest("base64url").slice(0, 27)}"`;
}

function etagMatches(req: Request, etag: string): boolean {
  const inm = req.headers.get("if-none-match");
  if (!inm) return false;
  if (inm.trim() === "*") return true;
  const strip = (t: string) => t.trim().replace(/^W\//, "");
  const target = strip(etag);
  return inm.split(",").some((t) => strip(t) === target);
}

/**
 * JSON response for public GETs with ETag + Cache-Control; returns 304 when If-None-Match matches.
 * `extraHeaders` is for CORS etc.
 */
export function cachedJson(req: Request, body: unknown, opts: PublicCacheOptions & { extraHeaders?: HeadersInit } = {}): Response {
  const text = JSON.stringify(body);
  const etag = computeEtag(text);
  const headers = new Headers(opts.extraHeaders);
  headers.set("ETag", etag);
  headers.set("Cache-Control", publicCacheControl(opts));
  headers.set("Vary", "Origin, Accept-Encoding"); // A2-10: single Vary (withCors merges, no duplicates)
  if (etagMatches(req, etag)) return new Response(null, { status: 304, headers });
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(text, { status: 200, headers });
}
