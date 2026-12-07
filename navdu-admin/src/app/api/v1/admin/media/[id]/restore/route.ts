import { restoreHandler } from "@/server/http/crud-routes";
import { mediaCrud } from "../../../_special";

export const runtime = "nodejs";
export const POST = restoreHandler<{ id: string }>(mediaCrud);
