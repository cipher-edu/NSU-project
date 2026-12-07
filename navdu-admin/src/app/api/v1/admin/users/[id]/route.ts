import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { usersService, usersWriteService } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = adminRoute<{ id: string }>(async ({ actor, params }) => ok(await usersService.get(actor, params.id)));
/** users.update. Body: { name?, email?, phone?, role?, status?, updatedAt? }. Disable/role change revokes sessions. */
export const PATCH = adminRoute<{ id: string }>(async ({ actor, params, req }) => ok(await usersWriteService.update(actor, params.id, await readJson(req))));
