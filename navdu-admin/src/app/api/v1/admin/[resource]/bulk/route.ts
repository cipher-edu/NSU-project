import { bulkHandlers } from "@/server/http/crud-routes";
import { resolveResource } from "../../_registry";

export const runtime = "nodejs";
/** PATCH { items:[{id,version,...patch}] } / DELETE { items:[{id,version?}] } — all-or-nothing (one transaction). */
export const { PATCH, DELETE } = bulkHandlers<{ resource: string }>(resolveResource);
