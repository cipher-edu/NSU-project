import { reorderHandler } from "@/server/http/crud-routes";
import { resolveResource } from "../../_registry";

export const runtime = "nodejs";
export const POST = reorderHandler<{ resource: string }>(resolveResource);
