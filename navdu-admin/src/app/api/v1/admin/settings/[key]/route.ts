import { z } from "zod";
import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { parseBody } from "@/server/http/validation";
import { settingsService } from "@/server/services/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = adminRoute<{ key: string }>(async ({ actor, params }) => ok(await settingsService.get(actor, params.key)));

const body = z.object({ value: z.unknown(), version: z.number().int().min(0).nullable().optional() });
/** Upsert. Body: { value, version } — version from GET (0 when not stored yet). */
export const PUT = adminRoute<{ key: string }>(async ({ actor, params, req }) => {
  const b = await parseBody(req, body, { maxBytes: 256 * 1024 });
  return ok(await settingsService.set(actor, params.key, { value: b.value, version: b.version ?? 0 }));
});
