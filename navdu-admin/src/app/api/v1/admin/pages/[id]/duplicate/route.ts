import { adminRoute } from "@/server/http/admin";
import { created } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { pagesService } from "@/server/services/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Body: { path } — new draft page with a copy of this page's draft. */
export const POST = adminRoute<{ id: string }>(async ({ actor, params, req }) => created(await pagesService.duplicate(actor, params.id, await readJson(req))));
