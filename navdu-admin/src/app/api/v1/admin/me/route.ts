import { adminRoute } from "@/server/http/admin";
import { ok } from "@/server/http/response";
import { permissionsOf } from "@/server/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Current user's id, login, role and permissions (for UI menus; server still enforces). */
export const GET = adminRoute(async ({ actor }) => ok({ id: actor.userId, login: actor.login, role: actor.role, permissions: permissionsOf(actor.role) }));
