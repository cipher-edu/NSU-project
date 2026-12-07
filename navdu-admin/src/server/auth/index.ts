/**
 * Joriy so'rov sessiyasi (Server Components, Server Actions, Route Handlers).
 *   const { user } = await requirePermission("orders.update");
 */
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasPermission, type Permission, type Role } from "../rbac";
import { ipFromHeaders } from "../security/ip";
import { CHANGE_PASSWORD_PATH, LOGIN_PATH, SESSION_COOKIE } from "./constants";
import { AuthError } from "./errors";
import { validateSessionToken, type SessionContext } from "./session";

export { AuthError, isAuthError } from "./errors";
export type { AuthUser, SessionContext } from "./session";
export { hasPermission, permissionsOf, canSeeNav, type Permission } from "../rbac";

/** So'rov davomida bir marta hisoblanadi. Sessiya yo'q/eskirgan bo'lsa null. */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const jar = await cookies();
  return validateSessionToken(jar.get(SESSION_COOKIE)?.value);
});

/**
 * API/Server Action uchun: sessiya yo'q → AuthError(UNAUTHORIZED); parol almashtirish majburiy bo'lsa →
 * AuthError(FORBIDDEN, reason PASSWORD_CHANGE_REQUIRED) (S1-08). Faqat parol almashtirish/chiqish oqimlari
 * `{ allowPasswordChange: true }` beradi.
 */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<SessionContext> {
  const s = await getSession();
  if (!s) throw new AuthError("UNAUTHORIZED");
  if (s.user.mustChangePassword && !opts.allowPasswordChange) {
    throw new AuthError("FORBIDDEN", "Avval parolni almashtiring", "PASSWORD_CHANGE_REQUIRED");
  }
  return s;
}

/** Ruxsat tekshiruvi (requireUser + rol ruxsati). */
export async function requirePermission(perm: Permission): Promise<SessionContext> {
  const s = await requireUser();
  if (!hasPermission(s.user.role, perm)) throw new AuthError("FORBIDDEN");
  return s;
}

/**
 * Sahifalar (Server Components) uchun: sessiya yo'q → /login, parol almashtirish majburiy → /account/password,
 * ruxsat yo'q → notFound() (HTTP 404, mavjudligini oshkor qilmaymiz — S3-08).
 */
export async function requirePageUser(perm?: Permission, opts: { allowPasswordChange?: boolean } = {}): Promise<SessionContext> {
  const s = await getSession();
  if (!s) redirect(LOGIN_PATH);
  if (s.user.mustChangePassword && !opts.allowPasswordChange) redirect(CHANGE_PASSWORD_PATH);
  if (perm && !hasPermission(s.user.role, perm)) notFound();
  return s;
}

/** Faqat berilgan rollar uchun sahifa (masalan /kit → ["owner","admin"]); boshqalarga 404. */
export async function requirePageRole(roles: readonly Role[]): Promise<SessionContext> {
  const s = await requirePageUser();
  if (!roles.includes(s.user.role)) notFound();
  return s;
}

/** IP va User-Agent (audit uchun). */
export async function getRequestInfo(): Promise<{ ip: string; userAgent: string | null }> {
  const h = await headers();
  return { ip: ipFromHeaders(h), userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}
