import { cachedJson } from "@/server/http/cache";
import { corsHeaders, preflight, publicGet } from "@/server/http/public";
import { parseLang, publicPages } from "@/server/services/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = preflight("GET, OPTIONS");
/** GET ?lang=uz|ru|en → { data: Record<path, PageContent> } — published pages, empty fields filled from uz, hidden blocks removed. ETag + short public cache. */
export const GET = publicGet(async ({ req, url }) => {
  const lang = parseLang(url.searchParams.get("lang"));
  return cachedJson(req, { data: await publicPages(lang) }, { maxAge: 30, sMaxAge: 60, swr: 300, extraHeaders: corsHeaders(req, "GET, OPTIONS") });
});
