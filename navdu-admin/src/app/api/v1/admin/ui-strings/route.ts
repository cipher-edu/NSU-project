import { adminRoute } from "@/server/http/admin";
import { json, ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { uiStringsService } from "@/server/services/ui-strings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** GET ?group=&q=&missing=ru|en|any&page&size → { data, meta, groups }. */
export const GET = adminRoute(async ({ actor, url }) => {
  const p = url.searchParams;
  const r = await uiStringsService.list(actor, {
    group: p.get("group") ?? undefined,
    q: p.get("q") ?? undefined,
    missing: (p.get("missing") ?? undefined) as never,
    page: p.get("page") ?? undefined,
    size: p.get("size") ?? undefined,
  } as never);
  return json(r);
});
/** PATCH { key, value: {uz,ru,en}, version } (or { items: [...] } for bulk) → updated row(s). */
export const PATCH = adminRoute(async ({ actor, req }) => {
  const body = (await readJson(req, { maxBytes: 512 * 1024 })) as Record<string, unknown>;
  if (body && Array.isArray(body.items)) return ok(await uiStringsService.bulkUpdate(actor, body));
  return ok(await uiStringsService.update(actor, body));
});
