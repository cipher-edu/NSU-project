import { itemHandlers } from "@/server/http/crud-routes";
import { mediaCrud } from "../../_special";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const { GET, PATCH, DELETE } = itemHandlers<{ id: string }>(mediaCrud);
