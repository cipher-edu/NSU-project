import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readOptionalJson } from "@/server/http/validation";
import { loginLimitsService } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** security.read — active login limits (process memory). */
export const GET = adminRoute(async ({ actor }) => ok(loginLimitsService.list(actor)));
/** security.update — body { ip?, login? } (both empty → clear all). Audited. */
export const DELETE = adminRoute(async ({ actor, req }) => {
  const body = await readOptionalJson(req);
  return ok(await loginLimitsService.clear(actor, body));
});
