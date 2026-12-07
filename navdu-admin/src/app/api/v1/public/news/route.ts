import { cachedJson } from "@/server/http/cache";
import { corsHeaders, preflight, publicGet } from "@/server/http/public";
import { parseLang, publicNewsFeed } from "@/server/services/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = preflight("GET, OPTIONS");
/** GET ?lang=uz|ru|en → { data: { channels, posts: RawPost[] } } — published, pinned first then date desc. ETag + short public cache. */
export const GET = publicGet(async ({ req, url }) => {
  const lang = parseLang(url.searchParams.get("lang"));
  return cachedJson(req, { data: await publicNewsFeed(lang) }, { maxAge: 30, sMaxAge: 60, swr: 300, extraHeaders: corsHeaders(req, "GET, OPTIONS") });
});
