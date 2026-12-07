import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { telegramTest } from "@/server/services/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** settings.update. Sends a test message with the stored telegram.notify config → { sent, configured }. 3/min per user. */
export const POST = adminRoute(async ({ actor }) => ok(await telegramTest(actor)));
