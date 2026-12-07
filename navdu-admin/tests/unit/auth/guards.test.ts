import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../src/db/client", async () => (await import("./_testdb")).createTestDbModule());

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
    set: (c: { name: string; value: string }) => jar.set(c.name, c.value),
  }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
// React cache() — testda oddiy funksiya (har chaqiruvda qayta hisoblanadi).
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { eq } from "drizzle-orm";
import { db } from "../../../src/db/client";
import { users } from "../../../src/db/schema";
import { requirePageRole, requirePageUser, requirePermission, requireUser } from "../../../src/server/auth";
import { SESSION_COOKIE } from "../../../src/server/auth/constants";
import { changePasswordAction } from "../../../src/server/auth/actions";
import { checkPasswordConfirm, hashPassword, verifyPassword } from "../../../src/server/auth/password";
import { createSession } from "../../../src/server/auth/session";

let userId: string;

beforeAll(async () => {
  const [u] = await db
    .insert(users)
    .values({ name: "Operator", login: "op1", passwordHash: await hashPassword("operator-pass-1"), role: "operator" })
    .returning();
  userId = u.id;
  jar.set(SESSION_COOKIE, (await createSession(userId)).token);
});

beforeEach(async () => {
  await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, userId));
});

describe("guards", () => {
  it("cookie name defaults to navdu_admin", () => {
    expect(SESSION_COOKIE).toBe(process.env.SESSION_COOKIE_NAME || "navdu_admin");
  });

  it("requireUser / requirePermission", async () => {
    expect((await requireUser()).user.id).toBe(userId);
    expect((await requirePermission("leads.update")).user.role).toBe("operator");
    await expect(requirePermission("users.read")).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });

  it("S1-08: mustChangePassword blocks requireUser (actions/API) except the password-change flow", async () => {
    await db.update(users).set({ mustChangePassword: true }).where(eq(users.id, userId));
    await expect(requireUser()).rejects.toMatchObject({ code: "FORBIDDEN", reason: "PASSWORD_CHANGE_REQUIRED" });
    await expect(requirePermission("leads.read")).rejects.toMatchObject({ reason: "PASSWORD_CHANGE_REQUIRED" });
    expect((await requireUser({ allowPasswordChange: true })).user.id).toBe(userId);
    await expect(requirePageUser()).rejects.toThrow("REDIRECT:/account/password");
  });

  it("S3-08: forbidden pages are 404 (notFound), role-gated pages too", async () => {
    await expect(requirePageUser("users.read")).rejects.toThrow("NOT_FOUND");
    await expect(requirePageRole(["owner", "admin"])).rejects.toThrow("NOT_FOUND");
    expect((await requirePageUser("leads.read")).user.id).toBe(userId);
  });

  it("no session → 401 / redirect to login", async () => {
    const saved = jar.get(SESSION_COOKIE)!;
    jar.delete(SESSION_COOKIE);
    await expect(requireUser()).rejects.toMatchObject({ code: "UNAUTHORIZED", status: 401 });
    await expect(requirePageUser()).rejects.toThrow("REDIRECT:/login");
    jar.set(SESSION_COOKIE, saved);
  });

  it("T2-12: changePasswordAction rejects a mismatched confirmation on the server", async () => {
    expect(checkPasswordConfirm("Abcdefghij-1", "Abcdefghij-1")).toBeNull();
    expect(checkPasswordConfirm("Abcdefghij-1", "Abcdefghij-2")).toBe("Parollar mos kelmadi");
    expect(checkPasswordConfirm("Abcdefghij-1", null)).toBe("Yangi parolni takrorlang");

    const fd = new FormData();
    fd.set("currentPassword", "operator-pass-1");
    fd.set("newPassword", "Brand-New-Pass-77");
    fd.set("confirm", "Brand-New-Pass-78");
    const res = await changePasswordAction(null, fd);
    expect(res).toEqual({ ok: false, error: "Parollar mos kelmadi", fields: { confirm: "Parollar mos kelmadi" } });
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    expect(await verifyPassword("operator-pass-1", u.passwordHash)).toBe(true);

    fd.set("confirm", "Brand-New-Pass-77");
    await expect(changePasswordAction(null, fd)).rejects.toThrow("REDIRECT:/");
    const [u2] = await db.select().from(users).where(eq(users.id, userId));
    expect(await verifyPassword("Brand-New-Pass-77", u2.passwordHash)).toBe(true);
  });
});
