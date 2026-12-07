import { adminRoute } from "@/server/http/admin";
import { NotFoundError } from "@/server/http/errors";
import { ok } from "@/server/http/response";
import { pagesService } from "@/server/services/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = adminRoute<{ id: string; version: string }>(async ({ actor, params }) => {
  if (!/^\d{1,9}$/.test(params.version)) throw new NotFoundError();
  return ok(await pagesService.getVersion(actor, params.id, Number(params.version)));
});
