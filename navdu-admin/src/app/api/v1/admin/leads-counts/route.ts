import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { leadsService } from "@/server/services/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** { new, in_progress, done, rejected } — lead counts by status (leads.read). */
export const GET = adminRoute(async ({ actor }) => ok(await leadsService.counts(actor)));
