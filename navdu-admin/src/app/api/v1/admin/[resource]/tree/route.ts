import { adminRoute } from "@/server/http/admin";
import { NotFoundError } from "@/server/http/errors";
import { ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { navigationTree } from "@/server/services/navigation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const only = (resource: string) => {
  if (resource !== "navigation") throw new NotFoundError();
};
/** GET /api/v1/admin/navigation/tree → { menu, stamp, items: NavTreeNode[] }. */
export const GET = adminRoute<{ resource: string }>(async ({ actor, params }) => {
  only(params.resource);
  return ok(await navigationTree.getTree(actor));
});
/** PUT /api/v1/admin/navigation/tree — body { stamp?, items } — saves the whole tree in one transaction. */
export const PUT = adminRoute<{ resource: string }>(async ({ actor, params, req }) => {
  only(params.resource);
  return ok(await navigationTree.saveTree(actor, await readJson(req, { maxBytes: 1024 * 1024 })));
});
