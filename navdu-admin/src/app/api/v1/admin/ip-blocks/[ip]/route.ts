import { adminRoute } from "@/server/http/admin";
import { ValidationError } from "@/server/http/errors";
import { ok } from "@/server/http/response";
import { ipBlocksService as svc } from "@/server/services/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ipOf = (raw: string) => {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new ValidationError("IP manzil noto'g'ri");
  }
};
export const GET = adminRoute<{ ip: string }>(async ({ actor, params }) => ok(await svc.get(actor, ipOf(params.ip))));
export const DELETE = adminRoute<{ ip: string }>(async ({ actor, params }) => ok(await svc.remove(actor, ipOf(params.ip))));
