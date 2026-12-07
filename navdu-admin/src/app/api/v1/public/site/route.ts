import { cachedJson } from "@/server/http/cache";
import { corsHeaders, preflight, publicGet } from "@/server/http/public";
import { parseLang, publicSite } from "@/server/services/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = preflight("GET, OPTIONS");
/** GET ?lang=uz|ru|en → { data: { menu, ui, contact, seo, headerPhotos, home } }. ETag + short public cache. */
export const GET = publicGet(async ({ req, url }) => {
  const lang = parseLang(url.searchParams.get("lang"));
  return cachedJson(req, { data: await publicSite(lang) }, { maxAge: 30, sMaxAge: 60, swr: 300, extraHeaders: corsHeaders(req, "GET, OPTIONS") });
});
