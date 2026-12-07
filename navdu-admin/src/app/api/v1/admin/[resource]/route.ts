import { collectionHandlers } from "@/server/http/crud-routes";
import { resolveResource } from "../_registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const { GET, POST } = collectionHandlers<{ resource: string }>(resolveResource);
