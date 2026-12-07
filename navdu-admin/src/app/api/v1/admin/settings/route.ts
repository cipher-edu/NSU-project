import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { settingsService } from "@/server/services/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** All known setting keys the user may read: [{ key, value, version, updatedAt }] (telegram token masked). */
export const GET = adminRoute(async ({ actor }) => ok(await settingsService.list(actor)));
