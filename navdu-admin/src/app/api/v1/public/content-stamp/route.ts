import { ok } from "@/server/http/response";
import { corsHeaders, preflight, publicGet } from "@/server/http/public";
import { contentStamp } from "@/server/services/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = preflight("GET, OPTIONS");
/** { data: { stamp: ISO } } — newest change across public content. Never cached. */
export const GET = publicGet(async ({ req }) => ok({ stamp: await contentStamp() }, { headers: { "Cache-Control": "no-store", ...corsHeaders(req, "GET, OPTIONS") } }));
