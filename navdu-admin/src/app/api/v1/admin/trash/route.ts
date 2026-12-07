import { adminRoute } from "@/server/http/admin";
import { list } from "@/server/http/response";
import { trashService } from "@/server/services/trash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Savat: `?page&size&type=pages,news&from&to&q`. */
export const GET = adminRoute(async ({ actor, url }) => {
  const p = url.searchParams;
  const get = (k: string) => p.get(k) ?? p.get(`filter[${k}]`) ?? undefined;
  const r = await trashService.list(actor, { page: get("page"), size: get("size"), type: get("type"), from: get("from"), to: get("to"), q: get("q") } as never);
  return list(r.data, r.meta);
});
