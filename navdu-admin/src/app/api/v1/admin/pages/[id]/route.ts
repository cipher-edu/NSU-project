import { itemHandlers } from "@/server/http/crud-routes";
import { pagesCrud } from "../../_special";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** GET → full page; PATCH { version, draft?, path?, sortOrder? } saves the draft; DELETE ?version= → savat. */
export const { GET, PATCH, DELETE } = itemHandlers<{ id: string }>(pagesCrud);
