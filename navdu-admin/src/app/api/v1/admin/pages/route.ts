import { collectionHandlers } from "@/server/http/crud-routes";
import { pagesCrud } from "../_special";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * GET ?page&size&sort&q&filter[status]&filter[prefix]=/faculties&deleted=only|with → list (no content).
 * POST { path, title?, draft?, sortOrder? } → new draft page (201).
 */
export const { GET, POST } = collectionHandlers(pagesCrud);
