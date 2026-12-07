import { adminRoute } from "@/server/http/admin";
import { NotFoundError } from "@/server/http/errors";
import { leadsService } from "@/server/services/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** GET /api/v1/admin/leads/export?status=&kind=&from=YYYY-MM-DD&to=&q= → CSV (UTF-8 BOM, ';'). */
export const GET = adminRoute<{ resource: string }>(async ({ actor, params, url }) => {
  if (params.resource !== "leads") throw new NotFoundError();
  const p = url.searchParams;
  const get = (k: string) => p.get(k) ?? p.get(`filter[${k}]`) ?? undefined;
  const { filename, csv } = await leadsService.exportCsv(actor, { status: get("status"), kind: get("kind"), from: get("from"), to: get("to"), q: p.get("q") ?? undefined });
  return new Response(csv, {
    status: 200,
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store, private" },
  });
});
