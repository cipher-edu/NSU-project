import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../src/db/client", async () => (await import("./_testdb")).createTestDbModule());

import { eq } from "drizzle-orm";
import { db } from "../../../src/db/client";
import { sessions, users } from "../../../src/db/schema";
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from "../../../src/server/auth/constants";
import { hashPassword } from "../../../src/server/auth/password";
import {
  createSession,
  hashSessionToken,
  purgeExpiredSessions,
  revokeAllUserSessions,
  revokeSessionToken,
  sessionCookie,
  validateSessionToken,
} from "../../../src/server/auth/session";

const H = 3_600_000;
let userId: string;

beforeAll(async () => {
  const [u] = await db
    .insert(users)
    .values({ name: "Muharrir", login: "editor1", passwordHash: await hashPassword("editor-pass-1"), role: "editor" })
    .returning();
  userId = u.id;
});

describe("session lifecycle", () => {
  it("creates a session storing only the sha256 of a 32-byte token", async () => {
    const now = new Date("2026-12-05T10:00:00Z");
    const { token, sessionId, expiresAt } = await createSession(userId, { ip: "1.2.3.4", userAgent: "vitest" }, now);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sessionId).toBe(hashSessionToken(token));
    expect(sessionId).not.toContain(token);
    expect(expiresAt.getTime() - now.getTime()).toBe(SESSION_ABSOLUTE_MS);
    const [row] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(row.ip).toBe("1.2.3.4");

    const ctx = await validateSessionToken(token, new Date(now.getTime() + 60_000));
    expect(ctx?.user).toMatchObject({ id: userId, login: "editor1", role: "editor" });
    expect(JSON.stringify(ctx)).not.toContain("password");
  });

  it("rejects malformed and unknown tokens", async () => {
    expect(await validateSessionToken(undefined)).toBeNull();
    expect(await validateSessionToken("short")).toBeNull();
    expect(await validateSessionToken("x".repeat(43))).toBeNull();
  });

  it("expires after 12h idle and refreshes lastSeenAt on activity", async () => {
    const t0 = new Date("2026-12-05T00:00:00Z");
    const { token, sessionId } = await createSession(userId, {}, t0);
    // 11h later: valid, touches lastSeenAt
    expect(await validateSessionToken(token, new Date(t0.getTime() + 11 * H))).not.toBeNull();
    const [row] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
    expect(row.lastSeenAt.getTime()).toBe(t0.getTime() + 11 * H);
    // 22h after start (11h idle) still valid
    expect(await validateSessionToken(token, new Date(t0.getTime() + 22 * H))).not.toBeNull();
    // then 12h idle → expired and deleted
    expect(await validateSessionToken(token, new Date(t0.getTime() + 22 * H + SESSION_IDLE_MS))).toBeNull();
    expect(await db.select().from(sessions).where(eq(sessions.id, sessionId))).toHaveLength(0);
  });

  it("expires after 7 days absolute even with constant activity", async () => {
    const t0 = new Date("2026-12-05T00:00:00Z");
    const { token } = await createSession(userId, {}, t0);
    for (let h = 10; h < 7 * 24; h += 10) {
      expect(await validateSessionToken(token, new Date(t0.getTime() + h * H))).not.toBeNull();
    }
    expect(await validateSessionToken(token, new Date(t0.getTime() + SESSION_ABSOLUTE_MS))).toBeNull();
  });

  it("logout revokes the session", async () => {
    const { token } = await createSession(userId);
    await revokeSessionToken(token);
    expect(await validateSessionToken(token)).toBeNull();
  });

  it("revoke all sessions (optionally keeping the current one)", async () => {
    const a = await createSession(userId);
    const b = await createSession(userId);
    const c = await createSession(userId);
    await revokeAllUserSessions(userId, a.sessionId);
    expect(await validateSessionToken(a.token)).not.toBeNull();
    expect(await validateSessionToken(b.token)).toBeNull();
    expect(await validateSessionToken(c.token)).toBeNull();
    await revokeAllUserSessions(userId);
    expect(await validateSessionToken(a.token)).toBeNull();
  });

  it("disabled user's sessions stop working", async () => {
    const { token } = await createSession(userId);
    await db.update(users).set({ status: "disabled" }).where(eq(users.id, userId));
    expect(await validateSessionToken(token)).toBeNull();
    await db.update(users).set({ status: "active" }).where(eq(users.id, userId));
  });

  it("purges expired sessions", async () => {
    await createSession(userId, {}, new Date("2020-01-01T00:00:00Z"));
    expect(await purgeExpiredSessions()).toBeGreaterThanOrEqual(1);
  });

  it("cookie is httpOnly, Secure, SameSite=Lax, named navdu_admin", () => {
    const c = sessionCookie("t", new Date());
    expect(c).toMatchObject({ name: process.env.SESSION_COOKIE_NAME || "navdu_admin", httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  });
});
