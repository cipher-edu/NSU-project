import { reorderHandler } from "@/server/http/crud-routes";
import { pagesCrud } from "../../_special";

export const runtime = "nodejs";
/** Body: { ids: uuid[] } → sortOrder = index. */
export const POST = reorderHandler(pagesCrud);
