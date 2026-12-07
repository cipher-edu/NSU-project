import { adminRoute } from "@/server/http/admin";
import { listQueryFor } from "@/server/http/crud-routes";
import { created, list } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { usersService, usersWriteService } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = adminRoute(async ({ actor, url }) => {
  const r = await usersService.list(actor, listQueryFor(usersService as never, url));
  return list(r.data, r.meta);
});
/** users.create. Body: { name, login, email?, phone?, role, password?, mustChangePassword? }. Generated password returned once. */
export const POST = adminRoute(async ({ actor, req }) => created(await usersWriteService.create(actor, await readJson(req))));
