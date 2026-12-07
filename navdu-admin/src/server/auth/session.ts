/**
 * Sessiyalar (Next'ga bog'liq emas — test qilish oson).
 * Token: 32 tasodifiy bayt (base64url) faqat cookie'da; DB'da sha256(token) hex saqlanadi.
 * Muddat: 12 soat harakatsizlik / 7 kun mutlaq.
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, lt, ne, or, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { sessions, users, type Role } from "../../db/schema/auth";
import {
  SESSION_ABSOLUTE_MS,
  SESSION_COOKIE,
  SESSION_IDLE_MS,
  SESSION_TOKEN_RE,
  SESSION_TOUCH_MS,
} from "./constants";

export type AuthUser = {
  id: string;
  name: string;
  login: string;
  email: string | null;
  role: Role;
  mustChangePassword: boolean;
};

export type SessionContext = {
  sessionId: string;
  expiresAt: Date;
  user: AuthUser;
};

export type ClientInfo = { ip?: string | null; userAgent?: string | null };

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isSessionTokenFormat(token: unknown): token is string {
  return typeof token === "string" && SESSION_TOKEN_RE.test(token);
}

/** Yangi sessiya. Token faqat qaytariladi (cookie'ga), DB'ga yozilmaydi. */
export async function createSession(
  userId: string,
  info: ClientInfo = {},
  now = new Date(),
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const sessionId = hashSessionToken(token);
  const expiresAt = new Date(now.getTime() + SESSION_ABSOLUTE_MS);
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    createdAt: now,
    expiresAt,
    lastSeenAt: now,
    ip: info.ip?.slice(0, 64) ?? null,
    userAgent: info.userAgent?.slice(0, 300) ?? null,
  });
  return { token, sessionId, expiresAt };
}

/**
 * Tokenni tekshiradi: format, mavjudlik, mutlaq va harakatsizlik muddati, foydalanuvchi faolligi.
 * Muddati o'tgan sessiya o'chiriladi. Faollik vaqti SESSION_TOUCH_MS da bir yangilanadi.
 */
export async function validateSessionToken(token: unknown, now = new Date()): Promise<SessionContext | null> {
  if (!isSessionTokenFormat(token)) return null;
  const id = hashSessionToken(token);
  const [row] = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      name: users.name,
      login: users.login,
      email: users.email,
      role: users.role,
      status: users.status,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);
  if (!row) return null;

  const t = now.getTime();
  if (row.expiresAt.getTime() <= t || row.lastSeenAt.getTime() + SESSION_IDLE_MS <= t || row.status !== "active") {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null;
  }
  if (t - row.lastSeenAt.getTime() >= SESSION_TOUCH_MS) {
    await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, id));
  }
  return {
    sessionId: row.sessionId,
    expiresAt: row.expiresAt,
    user: {
      id: row.userId,
      name: row.name,
      login: row.login,
      email: row.email,
      role: row.role,
      mustChangePassword: row.mustChangePassword,
    },
  };
}

export async function revokeSessionToken(token: unknown): Promise<void> {
  if (!isSessionTokenFormat(token)) return;
  await db.delete(sessions).where(eq(sessions.id, hashSessionToken(token)));
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Foydalanuvchining barcha sessiyalari (ixtiyoriy: joriysidan tashqari). Parol almashtirish/o'chirishda chaqiring. */
export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string,
  executor: Pick<typeof db, "delete"> = db,
): Promise<number> {
  const where = exceptSessionId
    ? and(eq(sessions.userId, userId), ne(sessions.id, exceptSessionId))
    : eq(sessions.userId, userId);
  const rows = await executor.delete(sessions).where(where).returning();
  return rows.length;
}

/** Eskirgan sessiyalarni tozalash (cron yoki login paytida). */
export async function purgeExpiredSessions(now = new Date()): Promise<number> {
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);
  const rows = await db
    .delete(sessions)
    .where(or(lt(sessions.expiresAt, now), lt(sessions.lastSeenAt, idleCutoff)))
    .returning();
  return rows.length;
}

export async function listUserSessions(userId: string) {
  return db
    .select({
      id: sessions.id,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
      ip: sessions.ip,
      userAgent: sessions.userAgent,
    })
    .from(sessions)
    .where(eq(sessions.userId, userId))
    .orderBy(sql`${sessions.lastSeenAt} desc`);
}

/** Cookie parametrlari. Secure — har doim (localhost brauzerlarda xavfsiz kontekst); faqat COOKIE_SECURE=0 o'chiradi. */
export function sessionCookie(token: string, expiresAt: Date) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.COOKIE_SECURE !== "0",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export function clearedSessionCookie() {
  return { ...sessionCookie("", new Date(0)), maxAge: 0 };
}
