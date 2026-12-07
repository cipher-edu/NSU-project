/**
 * Kirish mantig'i (Next'dan mustaqil): rate-limit (IP+login va IP), 5 xatodan keyin 15 daqiqa blok,
 * umumiy xato, audit. Server Action (actions.ts) shu funksiyani chaqiradi.
 *
 * Bloklash atomik (S1-01): parol tekshirilishidan OLDIN urinish bitta UPDATE bilan "band qilinadi"
 * (hisoblagich +1, 5-urinishda lockedUntil o'rnatiladi; bloklangan akkauntga qator qaytmaydi). Parallel so'rovlar
 * DB qator qulfi orqali ketma-ket bo'ladi — 15 daqiqada ko'pi bilan 5 ta taxmin tekshiriladi.
 * Muvaffaqiyatli kirish hisoblagichni nolga qaytaradi. Oxirgi xatodan 1 soat o'tsa hisoblagich 1 dan boshlanadi (S1-02).
 * Oxirgi xato vaqti sifatida users.updated_at ishlatiladi (claim uni `now` ga qo'yadi; alohida ustun migratsiyasiz).
 * Admin shu orada foydalanuvchini tahrirlasa so'nish kechikadi — xavfsiz tomonga.
 */
import "server-only";
import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { users } from "../../db/schema/auth";
import { audit } from "../security/audit";
import { alertAccountLocked, isBlocked } from "../security/incidents";
import { createRateLimiter, type RateLimiter } from "../security/rate-limit";
import { LOCKOUT_MS, LOCKOUT_THRESHOLD } from "./constants";
import { dummyHash, hashPassword, needsRehash, verifyPassword } from "./password";
import { createSession, purgeExpiredSessions, revokeSessionToken } from "./session";

const MIN = 60_000;
/** Shu vaqt ichida yangi xato bo'lmasa hisoblagich qaytadan boshlanadi. */
export const FAILED_DECAY_MS = 60 * MIN;

type LoginLimiters = { ipLogin: RateLimiter; ip: RateLimiter };
const g = globalThis as unknown as { __navduLoginRate2?: LoginLimiters };
const RL: LoginLimiters = (g.__navduLoginRate2 ??= {
  ipLogin: createRateLimiter({ windowMs: 15 * MIN, max: 10 }),
  ip: createRateLimiter({ windowMs: 15 * MIN, max: 30 }),
});

/** Barcha login limitlarini tozalash (testlar / owner). */
export function resetLoginRateLimits(): void {
  RL.ipLogin.clear();
  RL.ip.clear();
}

export type LoginLimitEntry = { scope: "ip" | "ip+login"; ip: string; login: string | null; retryAfterMs: number };

/** Hozir limitga tushgan IP / IP+login kalitlari (B3: /security sahifasi uchun, security.read). */
export function listLoginRateLimits(now = Date.now()): LoginLimitEntry[] {
  const out: LoginLimitEntry[] = [];
  for (const { key, retryAfterMs } of RL.ip.limitedKeys(now)) out.push({ scope: "ip", ip: key, login: null, retryAfterMs });
  for (const { key, retryAfterMs } of RL.ipLogin.limitedKeys(now)) {
    const i = key.indexOf("|");
    out.push({ scope: "ip+login", ip: key.slice(0, i), login: key.slice(i + 1), retryAfterMs });
  }
  return out;
}

/**
 * Login limitini olib tashlash (B3: /security, security.update). `ip` berilsa — shu IP ning barcha kalitlari,
 * `login` berilsa — shu loginning barcha IP'lardagi kalitlari; ikkalasi bo'lmasa hammasi. O'chirilgan kalitlar soni.
 */
export function clearLoginRateLimits(filter: { ip?: string; login?: string } = {}): number {
  const login = filter.login ? normalizeLogin(filter.login) : undefined;
  let n = 0;
  for (const e of listLoginRateLimits()) {
    if (filter.ip && e.ip !== filter.ip) continue;
    if (login && e.login !== login) continue;
    if (e.scope === "ip") RL.ip.reset(e.ip);
    else RL.ipLogin.reset(`${e.ip}|${e.login}`);
    n++;
  }
  if (!filter.ip && !login) resetLoginRateLimits();
  return n;
}

export const LOGIN_ERROR = "Login yoki parol noto'g'ri";
export const RATE_LIMIT_ERROR = "Juda ko'p urinish. Keyinroq qayta urinib ko'ring";

export function normalizeLogin(login: unknown): string {
  return typeof login === "string" ? login.normalize("NFKC").trim().toLowerCase().slice(0, 120) : "";
}

export type LoginInput = {
  login: unknown;
  password: unknown;
  ip: string;
  userAgent?: string | null;
  /** Eski sessiya tokeni (cookie'dan) — rotatsiya uchun o'chiriladi. */
  previousToken?: string | null;
};

export type LoginResult =
  | { ok: true; token: string; expiresAt: Date; userId: string; mustChangePassword: boolean }
  | { ok: false; reason: "invalid" | "rate_limit"; error: string };

/** Avval login bo'yicha, topilmasa email bo'yicha (login/email to'qnashuvida login ustun). */
async function findUser(login: string) {
  const [byLogin] = await db.select().from(users).where(eq(users.login, login)).limit(1);
  if (byLogin) return byLogin;
  const [byEmail] = await db.select().from(users).where(eq(users.email, login)).limit(1);
  return byEmail;
}

/**
 * Urinishni atomik band qilish. Akkaunt faol va bloklanmagan bo'lsa hisoblagichni oshiradi (yoki 1 soatdan keyin
 * 1 dan boshlaydi) va THRESHOLD ga yetsa shu yerning o'zida bloklaydi. Bloklangan/disabled — null.
 */
export async function claimLoginAttempt(userId: string, now: Date): Promise<{ attempt: number; locked: boolean } | null> {
  const decayCutoff = new Date(now.getTime() - FAILED_DECAY_MS);
  const lockUntil = new Date(now.getTime() + LOCKOUT_MS);
  const next = sql`(case when ${users.failedLogins} = 0 or ${users.updatedAt} < ${decayCutoff.toISOString()}::timestamptz or (${users.lockedUntil} is not null and ${users.lockedUntil} <= ${now.toISOString()}::timestamptz) then 1 else ${users.failedLogins} + 1 end)`;
  const rows = await db
    .update(users)
    .set({
      failedLogins: next,
      updatedAt: now,
      lockedUntil: sql`(case when ${next} >= ${LOCKOUT_THRESHOLD} then ${lockUntil.toISOString()}::timestamptz else null end)`,
    })
    .where(and(eq(users.id, userId), eq(users.status, "active"), or(isNull(users.lockedUntil), lte(users.lockedUntil, now))))
    .returning({ attempt: users.failedLogins, lockedUntil: users.lockedUntil });
  const r = rows[0];
  if (!r) return null;
  return { attempt: r.attempt, locked: r.lockedUntil !== null && r.lockedUntil.getTime() > now.getTime() };
}

export async function attemptLogin(input: LoginInput, now = new Date()): Promise<LoginResult> {
  const login = normalizeLogin(input.login);
  const password = typeof input.password === "string" ? input.password : "";
  const { ip } = input;
  const ua = input.userAgent?.slice(0, 300) ?? null;
  const t = now.getTime();
  const fail = (): LoginResult => ({ ok: false, reason: "invalid", error: LOGIN_ERROR });

  if ((await isBlocked(ip, t)) || RL.ip.hit(ip, t) || RL.ipLogin.hit(`${ip}|${login}`, t)) {
    await audit({ actor: null, actorLabel: login || null, action: "auth.login.rate_limited", entity: "auth", ip, userAgent: ua });
    return { ok: false, reason: "rate_limit", error: RATE_LIMIT_ERROR };
  }
  if (!login || !password || password.length > 256) {
    await verifyPassword("x".repeat(10), await dummyHash());
    return fail();
  }

  const user = await findUser(login);
  if (!user) {
    await verifyPassword(password, await dummyHash());
    await audit({ actor: null, actorLabel: login, action: "auth.login.failed", entity: "auth", after: { reason: "unknown_user" }, ip, userAgent: ua });
    return fail();
  }

  const actor = { id: user.id, login: user.login };
  const claim = await claimLoginAttempt(user.id, now);
  if (!claim) {
    // Bloklangan yoki disabled — parol baribir tekshiriladi (vaqt bo'yicha farq bo'lmasin), natija e'tiborsiz.
    await verifyPassword(password, user.passwordHash);
    const locked = user.status === "active";
    await audit({ actor, action: "auth.login.failed", entity: "users", entityId: user.id, after: { reason: locked ? "locked" : "disabled" }, ip, userAgent: ua });
    return fail();
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    if (claim.locked) {
      await audit({ actor, action: "auth.lockout", entity: "users", entityId: user.id, after: { minutes: LOCKOUT_MS / MIN }, ip, userAgent: ua });
      void alertAccountLocked(user.login, ip).catch(() => {});
    } else {
      await audit({ actor, action: "auth.login.failed", entity: "users", entityId: user.id, after: { reason: "bad_password", attempt: claim.attempt }, ip, userAgent: ua });
    }
    return fail();
  }

  // Muvaffaqiyat: hisoblagichlarni nolga, sessiyani yangilash (rotatsiya).
  await db
    .update(users)
    .set({
      failedLogins: 0,
      lockedUntil: null,
      lastLoginAt: now,
      lastLoginIp: ip.slice(0, 64),
      ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(password) } : {}),
    })
    .where(eq(users.id, user.id));
  if (input.previousToken) await revokeSessionToken(input.previousToken);
  const session = await createSession(user.id, { ip, userAgent: ua }, now);
  RL.ipLogin.reset(`${ip}|${login}`);
  await audit({ actor, action: "auth.login", entity: "users", entityId: user.id, ip, userAgent: ua });
  // Fon tozalash — xatosi kirishga ta'sir qilmasin.
  purgeExpiredSessions(now).catch(() => {});

  return { ok: true, token: session.token, expiresAt: session.expiresAt, userId: user.id, mustChangePassword: user.mustChangePassword };
}

/** Hozir bloklangan akkauntmi (UI uchun). */
export async function isAccountLocked(userId: string, now = new Date()): Promise<boolean> {
  const [r] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, userId), gt(users.lockedUntil, now))).limit(1);
  return !!r;
}
