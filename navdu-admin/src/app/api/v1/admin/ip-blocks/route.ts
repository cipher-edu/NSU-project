import { adminRoute } from "@/server/http/admin";
import { parseListQuery } from "@/server/http/query";
import { created, list } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { ipBlocksService as svc } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?all=1 includes expired blocks. */
export const GET = adminRoute(async ({ actor, url }) => {
  const q = parseListQuery(url.searchParams, { sortable: svc.sortable, defaultSort: svc.defaultSort });
  const r = await svc.list(actor, { ...q, active: url.searchParams.get("all") !== "1" });
  return list(r.data, r.meta);
});
/** Body: { ip, minutes, reason } — creates or extends a block. */
export const POST = adminRoute(async ({ actor, req }) => created(await svc.create(actor, await readJson(req))));
