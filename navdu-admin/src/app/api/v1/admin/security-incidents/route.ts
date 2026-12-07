import { adminRoute } from "@/server/http/admin";
import { parseListQuery } from "@/server/http/query";
import { list } from "@/server/http/response";
import { securityIncidentsService as svc } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = adminRoute(async ({ actor, url }) => {
  const r = await svc.list(actor, parseListQuery(url.searchParams, { sortable: svc.sortable, filterable: svc.filterable, defaultSort: svc.defaultSort }));
  return list(r.data, r.meta);
});
