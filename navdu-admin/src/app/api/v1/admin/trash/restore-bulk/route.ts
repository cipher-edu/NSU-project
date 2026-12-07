import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { trashService } from "@/server/services/trash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** `{ items: [{ type, id }], withParents? }` → `{ restored, failed, results[] }` (parents restored first). */
export const POST = adminRoute(async ({ actor, req }) => ok(await trashService.bulkRestore(actor, await readJson(req))));
