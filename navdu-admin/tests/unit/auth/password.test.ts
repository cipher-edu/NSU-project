import { describe, expect, it } from "vitest";
import {
  checkPasswordPolicy,
  generatePassword,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "../../../src/server/auth/password";

describe("password hashing (scrypt)", () => {
  it("hashes and verifies; wrong password fails", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("correct horse batterY", h)).toBe(false);
    expect(await verifyPassword("", h)).toBe(false);
  });

  it("uses a unique salt per hash", async () => {
    const [a, b] = await Promise.all([hashPassword("same-password-1"), hashPassword("same-password-1")]);
    expect(a).not.toBe(b);
    expect(a.split("$")[4]).not.toBe(b.split("$")[4]);
  });

  it("never throws on malformed or hostile stored hashes", async () => {
    for (const bad of ["", "plain", "bcrypt$x", "scrypt$1$8$1$aa$bb", "scrypt$1073741824$8$1$c2FsdHNhbHQ$" + "a".repeat(86), "scrypt$32768$8$1$$"]) {
      expect(await verifyPassword("whatever-123", bad)).toBe(false);
    }
  });

  it("rejects overlong input and flags weak params for rehash", async () => {
    expect(await verifyPassword("a".repeat(300), await hashPassword("short-ok-123"))).toBe(false);
    await expect(hashPassword("")).rejects.toThrow();
    expect(needsRehash("scrypt$16384$8$1$x$y")).toBe(true);
    expect(needsRehash(await hashPassword("abcdefghij1"))).toBe(false);
  });
});

describe("password policy", () => {
  it("requires min 10 chars", () => {
    expect(checkPasswordPolicy("short").ok).toBe(false);
    expect(checkPasswordPolicy("123456789").ok).toBe(false);
    expect(checkPasswordPolicy("1234567890a").ok).toBe(true);
  });
  it("rejects trivial and login-containing passwords", () => {
    expect(checkPasswordPolicy("aaaaaaaaaaaa").ok).toBe(false);
    expect(checkPasswordPolicy("Owner2026!!x", { login: "owner" }).ok).toBe(false);
    expect(checkPasswordPolicy("a".repeat(257)).ok).toBe(false);
  });
  it("generates strong passwords that pass policy", () => {
    const p = generatePassword();
    expect(p).toHaveLength(20);
    expect(checkPasswordPolicy(p).ok).toBe(true);
    expect(generatePassword()).not.toBe(p);
  });
});
