/**
 * S1 (auth/sessiya) — topilmalarni isbotlovchi testlar. In-memory PGlite (QA/ish bazalariga tegmaydi).
 * Ishga tushirish: npx vitest run tests/security/s1
 * "FINDING" testlari B2 tuzatishlaridan keyin "FIXED" ga aylantirildi (tuzatish ishlashini tasdiqlaydi).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../src/db/client", async () => (await import("../../unit/auth/_testdb")).createTestDbModule());

import { eq } from "drizzle-orm";
import { db } from "../../../src/db/client";
import { users, sessions } from "../../../src/db/schema";
import { changeOwnPassword, resetPasswordChangeLimits } from "../../../src/server/auth/account";
import { attemptLogin, resetLoginRateLimits } from "../../../src/server/auth/login";
import { hashPassword } from "../../../src/server/auth/password";
import { createSession, hashSessionToken, validateSessionToken } from "../../../src/server/auth/session";
import { createRateLimiter } from "../../../src/server/security/rate-limit";

const PASS = "S1-Correct-Horse-2026";
let userId: string;
let ipN = 0;
const ip = () => `10.1.${Math.floor(++ipN / 250)}.${ipN % 250}`;

beforeAll(async () => {
  const [u] = await db
    .insert(users)
    .values({ name: "S1 Target", login: "s1.target", email: "s1@example.uz", passwordHash: await hashPassword(PASS), role: "admin" })
    .returning();
  userId = u.id;
});

beforeEach(async () => {
  resetLoginRateLimits();
  await db.update(users).set({ failedLogins: 0, lockedUntil: null, status: "active" }).where(eq(users.id, userId));
});

describe("S1-01 lockout race (parallel attempts)", () => {
  it("FIXED: a parallel burst evaluates at most 5 guesses; the correct 10th guess is rejected", async () => {
    const wrong = Array.from({ length: 9 }, (_, i) => attemptLogin({ login: "s1.target", password: `wrong-${i}-xxxxxxxx`, ip: ip() }));
    const right = attemptLogin({ login: "s1.target", password: PASS, ip: ip() });
    const res = await Promise.all([...wrong, right]);
    expect(res.at(-1)?.ok).toBe(false);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.lockedUntil).not.toBeNull();
    expect(u.failedLogins).toBe(5);
  });
});

describe("S1-02 failed counter never decays", () => {
  it("FIXED: 4 old failures + 1 new failure (weeks later) does NOT lock the account", async () => {
    const t0 = new Date("2026-11-01T00:00:00Z");
    for (let i = 0; i < 4; i++) await attemptLogin({ login: "s1.target", password: `bad-${i}-xxxxxxxx`, ip: ip() }, t0);
    const later = new Date("2026-11-30T00:00:00Z");
    await attemptLogin({ login: "s1.target", password: "bad-late-xxxxxxxx", ip: ip() }, later);
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.lockedUntil).toBeNull();
    expect(u.failedLogins).toBe(1);
  });
});

describe("S1-03 limiter keeps counting while limited", () => {
  it("FIXED: rejected hits during the block do not extend it", () => {
    const rl = createRateLimiter({ windowMs: 1000, max: 2 });
    rl.hit("k", 0);
    rl.hit("k", 1);
    for (let t = 100; t <= 900; t += 100) rl.hit("k", t); // rad etilgan urinishlar
    expect(rl.hit("k", 1500)).toBe(false); // oyna (1000ms) tugadi — blok cho'zilmadi
  });
});

describe("controls that hold (regression)", () => {
  it("lockout key is per-user: login vs email vs casing all count to the same account", async () => {
    const variants = ["s1.target", "S1.TARGET", " s1.target ", "s1@example.uz", "S1@EXAMPLE.UZ"];
    for (const v of variants) await attemptLogin({ login: v, password: "nope-nope-nope", ip: ip() });
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(u.lockedUntil).not.toBeNull();
    const r = await attemptLogin({ login: "s1.target", password: PASS, ip: ip() });
    expect(r.ok).toBe(false);
  });

  it("session token is stored only as sha256 and validated; disabled user loses session", async () => {
    const s = await createSession(userId);
    const [row] = await db.select().from(sessions).where(eq(sessions.id, hashSessionToken(s.token)));
    expect(row).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain(s.token);
    await db.update(users).set({ status: "disabled" }).where(eq(users.id, userId));
    expect(await validateSessionToken(s.token)).toBeNull();
  });

  it("password change without keepSessionId revokes every session (action then issues a fresh one — S1-07)", async () => {
    const a = await createSession(userId);
    const b = await createSession(userId);
    const ctxA = await validateSessionToken(a.token);
    const NEW = "S1-New-Password-2026!";
    expect(ctxA).not.toBeNull();
    const r = await changeOwnPassword(userId, PASS, NEW);
    expect(r.ok).toBe(true);
    expect(await validateSessionToken(b.token)).toBeNull();
    expect(await validateSessionToken(a.token)).toBeNull();
    await db.update(users).set({ passwordHash: await hashPassword(PASS) }).where(eq(users.id, userId));
  });

  it("FIXED S1-06: current-password guesses are limited (5/15 min) and then every session is revoked", async () => {
    const s = await createSession(userId);
    const results = [];
    for (let i = 0; i < 8; i++) results.push(await changeOwnPassword(userId, `guess-${i}-xxxxxxxx`, "S1-Another-Pass-2026"));
    expect(results.every((r) => !r.ok)).toBe(true);
    expect(results.some((r) => !r.ok && r.signedOut)).toBe(true);
    expect(await validateSessionToken(s.token)).toBeNull();
    // the right password is also refused while limited
    expect((await changeOwnPassword(userId, PASS, "S1-Another-Pass-2026")).ok).toBe(false);
    resetPasswordChangeLimits();
  });
});

describe("S1 timing (informational)", () => {
  it("unknown user vs existing user with wrong password: median latency within 25%", async () => {
    const med = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const unk: number[] = [];
    const known: number[] = [];
    for (let i = 0; i < 4; i++) {
      resetLoginRateLimits();
      await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, userId));
      let t = performance.now();
      await attemptLogin({ login: `nobody${i}`, password: "wrong-wrong-wrong", ip: ip() });
      unk.push(performance.now() - t);
      t = performance.now();
      await attemptLogin({ login: "s1.target", password: "wrong-wrong-wrong", ip: ip() });
      known.push(performance.now() - t);
    }
    const [u, k] = [med(unk), med(known)];
    console.log(`[S1 timing] unknown=${u.toFixed(1)}ms known-wrong=${k.toFixed(1)}ms`);
    expect(Math.abs(u - k) / Math.max(u, k)).toBeLessThan(0.25);
  });
});
