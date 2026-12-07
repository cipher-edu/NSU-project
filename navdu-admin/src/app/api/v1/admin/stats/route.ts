import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { statsService } from "@/server/services/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Dashboard: pages/news/programs/leads counts + recentLeads + recentAudit. */
export const GET = adminRoute(async ({ actor }) => ok(await statsService.dashboard(actor)));
