/** Parolni almashtirish / o'rnatish (Next'dan mustaqil). B3 foydalanuvchi boshqaruvi ham shularni ishlatadi. */
import "server-only";
import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { users } from "../../db/schema/auth";
import { audit, type AuditActor } from "../security/audit";
import { createRateLimiter, type RateLimiter } from "../security/rate-limit";
import { checkPasswordPolicy, hashPassword, verifyPassword } from "./password";
import { revokeAllUserSessions } from "./session";

/** S1-06: joriy parolni taxmin qilish — foydalanuvchi bo'yicha 5 xato / 15 daqiqa; oshsa barcha sessiyalar bekor. */
export const CURRENT_PASSWORD_MAX_FAILS = 5;
const g = globalThis as unknown as { __navduPwChange?: RateLimiter };
const PW_RL: RateLimiter = (g.__navduPwChange ??= createRateLimiter({ windowMs: 15 * 60_000, max: CURRENT_PASSWORD_MAX_FAILS }));
export function resetPasswordChangeLimits(): void {
  PW_RL.clear();
}

export type PasswordChangeResult =
  | { ok: true }
  | { ok: false; field: "currentPassword" | "newPassword"; error: string; signedOut?: boolean };

/**
 * O'z parolini almashtirish: joriy parol tekshiriladi (5 xato/15 daq — keyin barcha sessiyalar bekor),
 * muvaffaqiyatda sessiyalar bekor qilinadi (keepSessionId berilmasa — hammasi; action yangi sessiya beradi, S1-07).
 */
export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  opts: { keepSessionId?: string; ip?: string | null } = {},
): Promise<PasswordChangeResult> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || user.status !== "active") return { ok: false, field: "currentPassword", error: "Foydalanuvchi topilmadi" };
  // Reserve attempt atomically BEFORE async scrypt to prevent parallel brute-force race.
  if (PW_RL.hit(userId)) {
    return { ok: false, field: "currentPassword", error: "Juda ko'p urinish. Keyinroq qayta urinib ko'ring", signedOut: false };
  }
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    const exhausted = PW_RL.isLimited(userId);
    await audit({
      actor: { id: user.id, login: user.login },
      action: exhausted ? "auth.password.change.locked" : "auth.password.change.failed",
      entity: "users",
      entityId: user.id,
      ip: opts.ip,
    });
    if (exhausted) {
      await revokeAllUserSessions(userId);
      return { ok: false, field: "currentPassword", error: "Juda ko'p noto'g'ri urinish. Qayta kiring", signedOut: true };
    }
    return { ok: false, field: "currentPassword", error: "Joriy parol noto'g'ri" };
  }
  const policy = checkPasswordPolicy(newPassword, { login: user.login, name: user.name });
  if (!policy.ok) {
    PW_RL.reset(userId);
    return { ok: false, field: "newPassword", error: policy.error };
  }
  if (await verifyPassword(newPassword, user.passwordHash)) {
    PW_RL.reset(userId);
    return { ok: false, field: "newPassword", error: "Yangi parol eskisidan farq qilishi kerak" };
  }
  const nextHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash: nextHash, mustChangePassword: false, passwordChangedAt: new Date() })
      .where(eq(users.id, userId));
    await revokeAllUserSessions(userId, opts.keepSessionId, tx);
    await audit({ actor: { id: user.id, login: user.login }, action: "auth.password.change", entity: "users", entityId: user.id, ip: opts.ip }, tx);
  });
  PW_RL.reset(userId);
  return { ok: true };
}

/**
 * Admin tomonidan parol o'rnatish (yangi foydalanuvchi yoki tiklash). Siyosat tekshiriladi,
 * barcha sessiyalar bekor qilinadi, odatda mustChangePassword=true.
 */
export async function setUserPassword(
  userId: string,
  newPassword: string,
  opts: { actor: AuditActor; mustChangePassword?: boolean; ip?: string | null },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const [user] = await db.select({ login: users.login, name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { ok: false, error: "Foydalanuvchi topilmadi" };
  const policy = checkPasswordPolicy(newPassword, user);
  if (!policy.ok) return policy;
  const nextHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash: nextHash,
        mustChangePassword: opts.mustChangePassword ?? true,
        passwordChangedAt: new Date(),
        failedLogins: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, userId));
    await revokeAllUserSessions(userId, undefined, tx);
    await audit({ actor: opts.actor, action: "auth.password.reset", entity: "users", entityId: userId, ip: opts.ip }, tx);
  });
  return { ok: true };
}
