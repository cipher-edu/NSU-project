import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../src/db/client", async () => (await import("./_testdb")).createTestDbModule());

import { and, desc, eq } from "drizzle-orm";
import { db } from "../../../src/db/client";
import { auditLog, users } from "../../../src/db/schema";
import { changeOwnPassword } from "../../../src/server/auth/account";
import { LOCKOUT_MS } from "../../../src/server/auth/constants";
import {
  attemptLogin,
  clearLoginRateLimits,
  FAILED_DECAY_MS,
  listLoginRateLimits,
  LOGIN_ERROR,
  resetLoginRateLimits,
} from "../../../src/server/auth/login";
import { hashPassword } from "../../../src/server/auth/password";
import { createSession, validateSessionToken } from "../../../src/server/auth/session";

const PASS = "Karvon-Owner-2026";
let userId: string;
let ipN = 0;
const nextIp = () => `10.0.0.${++ipN}`;

beforeAll(async () => {
  const [u] = await db
    .insert(users)
    .values({ name: "Egasi", login: "owner", email: "owner@example.uz", passwordHash: await hashPassword(PASS), role: "owner" })
    .returning();
  userId = u.id;
});

beforeEach(async () => {
  resetLoginRateLimits();
  await db.update(users).set({ failedLogins: 0, lockedUntil: null, status: "active" }).where(eq(users.id, userId));
});

const lastAudit = async () => (await db.select().from(auditLog).orderBy(desc(auditLog.at)).limit(1))[0];

describe("login", () => {
  it("succeeds with login or email (case-insensitive), creates a session and audits", async () => {
    const r = await attemptLogin({ login: "  OWNER ", password: PASS, ip: nextIp(), userAgent: "vitest" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((await validateSessionToken(r.token))?.user.id).toBe(userId);
    const a = await lastAudit();
    expect(a).toMatchObject({ action: "auth.login", actorId: userId, entity: "users" });
    expect(JSON.stringify(a)).not.toContain(PASS);

    const byEmail = await attemptLogin({ login: "Owner@Example.uz", password: PASS, ip: nextIp() });
    expect(byEmail.ok).toBe(true);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.lastLoginAt).not.toBeNull();
  });

  it("returns the same generic error for unknown user and wrong password", async () => {
    const a = await attemptLogin({ login: "nobody", password: PASS, ip: nextIp() });
    const b = await attemptLogin({ login: "owner", password: "wrong-password-x", ip: nextIp() });
    expect(a).toEqual({ ok: false, reason: "invalid", error: LOGIN_ERROR });
    expect(b).toEqual(a);
    expect((await lastAudit()).action).toBe("auth.login.failed");
  });

  it("rotates the session on login (previous token revoked)", async () => {
    const old = await createSession(userId);
    const r = await attemptLogin({ login: "owner", password: PASS, ip: nextIp(), previousToken: old.token });
    expect(r.ok).toBe(true);
    expect(await validateSessionToken(old.token)).toBeNull();
  });

  it("locks the account for 15 minutes after 5 failures, even for the right password", async () => {
    const t0 = new Date("2026-12-05T12:00:00Z");
    for (let i = 0; i < 5; i++) {
      const r = await attemptLogin({ login: "owner", password: `bad-password-${i}`, ip: nextIp() }, t0);
      expect(r.ok).toBe(false);
    }
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.lockedUntil?.getTime()).toBe(t0.getTime() + LOCKOUT_MS);
    const locks = await db.select().from(auditLog).where(and(eq(auditLog.action, "auth.lockout"), eq(auditLog.actorId, userId)));
    expect(locks.length).toBeGreaterThanOrEqual(1);

    const during = await attemptLogin({ login: "owner", password: PASS, ip: nextIp() }, new Date(t0.getTime() + LOCKOUT_MS - 1000));
    expect(during).toEqual({ ok: false, reason: "invalid", error: LOGIN_ERROR });

    const after = await attemptLogin({ login: "owner", password: PASS, ip: nextIp() }, new Date(t0.getTime() + LOCKOUT_MS + 1000));
    expect(after.ok).toBe(true);
    const [u2] = await db.select().from(users).where(eq(users.id, userId));
    expect(u2.failedLogins).toBe(0);
    expect(u2.lockedUntil).toBeNull();
  });

  it("successful login resets the failure counter", async () => {
    const ip = nextIp();
    for (let i = 0; i < 4; i++) await attemptLogin({ login: "owner", password: "nope-nope-nope", ip });
    expect((await attemptLogin({ login: "owner", password: PASS, ip })).ok).toBe(true);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.failedLogins).toBe(0);
  });

  it("disabled users cannot log in", async () => {
    await db.update(users).set({ status: "disabled" }).where(eq(users.id, userId));
    const r = await attemptLogin({ login: "owner", password: PASS, ip: nextIp() });
    expect(r.ok).toBe(false);
  });

  it("rate-limits per IP+login (10 / 15 min) with a distinct message", async () => {
    const ip = nextIp();
    const results = [];
    for (let i = 0; i < 11; i++) results.push(await attemptLogin({ login: "ghost", password: "whatever-123", ip }));
    expect(results.slice(0, 10).every((r) => !r.ok && r.reason === "invalid")).toBe(true);
    expect(results[10]).toMatchObject({ ok: false, reason: "rate_limit" });
    // another IP is unaffected
    expect((await attemptLogin({ login: "ghost", password: "whatever-123", ip: nextIp() })).ok).toBe(false);
    expect((await lastAudit()).action).toBe("auth.login.failed");
  });

  it("rejects non-string input without throwing", async () => {
    const r = await attemptLogin({ login: { $ne: "" }, password: ["x"], ip: nextIp() });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("password change revokes other sessions and clears mustChangePassword", async () => {
    await db.update(users).set({ mustChangePassword: true }).where(eq(users.id, userId));
    const keep = await createSession(userId);
    const other = await createSession(userId);
    expect((await changeOwnPassword(userId, "wrong-current-1", "New-Strong-Pass-1")).ok).toBe(false);
    expect((await changeOwnPassword(userId, PASS, "short")).ok).toBe(false);
    const res = await changeOwnPassword(userId, PASS, "New-Strong-Pass-1", { keepSessionId: keep.sessionId });
    expect(res.ok).toBe(true);
    expect(await validateSessionToken(keep.token)).not.toBeNull();
    expect(await validateSessionToken(other.token)).toBeNull();
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.mustChangePassword).toBe(false);
    expect((await attemptLogin({ login: "owner", password: "New-Strong-Pass-1", ip: nextIp() })).ok).toBe(true);
  });

  it("S1-01: parallel guesses cannot exceed the lockout threshold", async () => {
    const burst = await Promise.all([
      ...Array.from({ length: 12 }, (_, i) => attemptLogin({ login: "owner", password: `par-wrong-${i}`, ip: nextIp() })),
      attemptLogin({ login: "owner", password: "New-Strong-Pass-1", ip: nextIp() }),
    ]);
    expect(burst.at(-1)?.ok).toBe(false);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.failedLogins).toBe(5);
    expect(u.lockedUntil).not.toBeNull();
    const evaluated = await db.select().from(auditLog).where(and(eq(auditLog.actorId, userId), eq(auditLog.action, "auth.login.failed")));
    expect(evaluated.filter((r) => (r.after as { reason?: string } | null)?.reason === "locked").length).toBeGreaterThanOrEqual(8);
  });

  it("S1-02: failure counter restarts after an hour without failures", async () => {
    const t0 = new Date("2026-12-01T00:00:00Z");
    for (let i = 0; i < 4; i++) await attemptLogin({ login: "owner", password: `old-${i}-xxxxxxxx`, ip: nextIp() }, t0);
    const t1 = new Date(t0.getTime() + FAILED_DECAY_MS + 1000);
    await attemptLogin({ login: "owner", password: "late-xxxxxxxx", ip: nextIp() }, t1);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.failedLogins).toBe(1);
    expect(u.lockedUntil).toBeNull();
  });

  it("login rate limits can be listed and cleared per IP / login (for /security)", async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i++) await attemptLogin({ login: "ghost2", password: "whatever-123", ip });
    expect((await attemptLogin({ login: "ghost2", password: "whatever-123", ip })).ok).toBe(false);
    const listed = listLoginRateLimits();
    expect(listed.some((e) => e.scope === "ip+login" && e.ip === ip && e.login === "ghost2")).toBe(true);
    expect(clearLoginRateLimits({ ip })).toBeGreaterThanOrEqual(1);
    expect(listLoginRateLimits().some((e) => e.ip === ip)).toBe(false);
    const r = await attemptLogin({ login: "ghost2", password: "whatever-123", ip });
    expect(r).toMatchObject({ reason: "invalid" });
  });
});
