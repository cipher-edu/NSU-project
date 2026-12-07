/**
 * Server Actions yordamchisi (D1/D2): sessiya → Actor, xizmat chaqiruvi, xatolarni ActionResult ga aylantirish.
 * Sahifalar va Server Actions DB'ga to'g'ridan-to'g'ri murojaat qilmaydi — faqat `@/server/services`.
 */
import "server-only";
import { getRequestInfo, isAuthError, requirePageUser, requireUser, type SessionContext } from "@/server/auth";
import type { Permission } from "@/server/rbac";
import { coerceAppError } from "@/server/http/errors";
import { actorFromUser } from "@/server/services/deps";
import type { Actor } from "@/server/services/types";
import type { ActionError, ActionResult, ListQuery } from "@/components/admin/types";

export async function actorFrom(session: SessionContext): Promise<Actor> {
  const { ip } = await getRequestInfo();
  return actorFromUser({ id: session.user.id, login: session.user.login, role: session.user.role }, { ip });
}

/** Sahifa (Server Component) uchun: sessiya + ruxsat, Actor. */
export async function pageActor(perm?: Permission): Promise<{ session: SessionContext; actor: Actor }> {
  const session = await requirePageUser(perm);
  return { session, actor: await actorFrom(session) };
}

export function toActionError(e: unknown): ActionError {
  if (isAuthError(e)) return { ok: false, code: e.code, message: e.message };
  const app = coerceAppError(e);
  if (app) {
    const code = (["VALIDATION", "NOT_FOUND", "FORBIDDEN", "UNAUTHORIZED", "CONFLICT", "RATE_LIMIT"] as const).find((c) => c === app.code) ?? "INTERNAL";
    return { ok: false, code, message: app.message, fields: app.fields };
  }
  console.error("[admin action]", e instanceof Error ? e.message : e);
  return { ok: false, code: "INTERNAL", message: "Kutilmagan xato. Qayta urinib ko'ring." };
}

/** Server Action tanasi: sessiya tekshiriladi, xizmat xatolari ActionResult'ga aylanadi. */
export async function run<T>(fn: (actor: Actor, session: SessionContext) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const session = await requireUser();
    const actor = await actorFrom(session);
    const data = await fn(actor, session);
    return { ok: true, data: JSON.parse(JSON.stringify(data ?? null)) as T };
  } catch (e) {
    return toActionError(e);
  }
}

/** Sahifada ro'yxat yuklash: xato bo'lsa bo'sh natija + xabar (ResourceListPage xato holatini ko'rsatadi). */
export async function loadList<T>(
  fn: () => Promise<{ data: T[]; meta: { page: number; size: number; total: number } }>,
  q: ListQuery,
): Promise<{ rows: T[]; meta: { page: number; size: number; total: number }; error: string | null }> {
  try {
    const r = await fn();
    return { rows: JSON.parse(JSON.stringify(r.data)) as T[], meta: r.meta, error: null };
  } catch (e) {
    if (isAuthError(e)) throw e;
    return { rows: [], meta: { page: q.page, size: q.size, total: 0 }, error: toActionError(e).message };
  }
}

/** UI ListQuery (URL) → xizmat ListQuery. */
export function toServiceQuery(q: ListQuery, filterMap?: Record<string, string>): import("@/server/http/query").ListQuery {
  const sort = q.sort ? [{ field: q.sort.replace(/^-/, ""), dir: q.sort.startsWith("-") ? ("desc" as const) : ("asc" as const) }] : [];
  const filter: Record<string, string> = {};
  for (const [k, v] of Object.entries(q.filter)) filter[filterMap?.[k] ?? k] = v;
  return { page: q.page, size: q.size, sort, q: q.q || undefined, filter };
}
