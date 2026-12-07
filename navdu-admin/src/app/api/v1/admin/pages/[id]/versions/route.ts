import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { pagesService } from "@/server/services/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Version history (newest first, without content). */
export const GET = adminRoute<{ id: string }>(async ({ actor, params }) => ok(await pagesService.versions(actor, params.id)));
