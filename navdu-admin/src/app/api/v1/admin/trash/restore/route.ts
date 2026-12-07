import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { trashService } from "@/server/services/trash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** `{ type, id, withParents? }`. Deleted parent without withParents → 409 `details.reason = "PARENT_DELETED"`, `details.parents`. */
export const POST = adminRoute(async ({ actor, req }) => ok(await trashService.restore(actor, await readJson(req))));
