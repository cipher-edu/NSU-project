import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readOptionalJson } from "@/server/http/validation";
import { usersWriteService } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** users.update. Body: { password? } (omit → generated, returned once). Revokes sessions, forces password change. */
export const POST = adminRoute<{ id: string }>(async ({ actor, params, req }) => {
  const body = await readOptionalJson(req);
  return ok(await usersWriteService.resetPassword(actor, params.id, body));
});
