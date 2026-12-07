import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { pagesService } from "@/server/services/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Body: { version, note? } (pages.publish). */
export const POST = adminRoute<{ id: string }>(async ({ actor, params, req }) => ok(await pagesService.publish(actor, params.id, await readJson(req))));
