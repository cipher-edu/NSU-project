import { restoreHandler } from "@/server/http/crud-routes";
import { resolveResource } from "../../../_registry";

export const runtime = "nodejs";
export const POST = restoreHandler<{ resource: string; id: string }>(resolveResource);
