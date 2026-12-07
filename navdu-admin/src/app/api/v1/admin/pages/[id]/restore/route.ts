import { restoreHandler } from "@/server/http/crud-routes";
import { pagesCrud } from "../../../_special";

export const runtime = "nodejs";
export const POST = restoreHandler<{ id: string }>(pagesCrud);
