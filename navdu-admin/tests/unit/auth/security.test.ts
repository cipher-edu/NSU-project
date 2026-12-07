import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../../src/db/client", async () => (await import("./_testdb")).createTestDbModule());

import { eq } from "drizzle-orm";
import { db } from "../../../src/db/client";
import { auditLog, ipBlocks, securityIncidents } from "../../../src/db/schema";
import {
  adminOriginAllowed,
  audit,
  clientIp,
  countAccepted,
  isValidIp,
  createRateLimiter,
  detectAttack,
  diffForAudit,
  hitRateLimit,
  PUBLIC_GLOBAL_MAX,
  isBlocked,
  recordIncident,
  resetIncidentState,
  resetPublicRateLimits,
} from "../../../src/server/security";

const req = (headers: Record<string, string>, url = "https://admin.malikkarvon.uz/api/v1/admin/x") =>
  new Request(url, { headers });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("IDS detectAttack", () => {
  it("passes normal Uzbek/Russian input", () => {
    expect(detectAttack({ name: "Oʻtkir Gʻaniyev", phone: "+998 90 123 45 67", message: "Salom!\n2 kishi, soat 19:00 da" })).toBeNull();
    expect(detectAttack({ name: "Мария", guests: 4 })).toBeNull();
  });
  it("detects XSS, SQLi, traversal, template, CRLF, NUL, bidi, type confusion", () => {
    expect(detectAttack({ name: "<script>alert(1)</script>" })?.kind).toBe("XSS");
    expect(detectAttack({ name: "' OR '1'='1" })?.kind).toBe("SQL injection");
    expect(detectAttack({ name: "../../etc/passwd" })?.kind).toBe("Path traversal");
    expect(detectAttack({ name: "{{7*7}}" })?.kind).toBe("Template injection");
    expect(detectAttack({ name: "a\r\nb" })?.kind).toBe("CRLF injection");
    expect(detectAttack({ name: "a\u0000b" })?.kind).toBe("NUL bayt");
    expect(detectAttack({ name: "a‮b" })?.kind).toBe("Bidi/yashirin belgi");
    expect(detectAttack({ name: { $gt: "" } })?.kind).toBe("Tur almashtirish");
    expect(detectAttack({ name: "a\u202Eb" })?.severity).toBe("low");
    expect(detectAttack({ name: "<script>" })?.severity).toBe("high");
    expect(detectAttack({ name: "%3Cscript%3E" })?.kind).toBe("XSS");
    expect(detectAttack({ message: "%253Cscript%253E" })?.kind).toBe("XSS");
    expect(detectAttack({ message: "&lt;script&gt;" })?.kind).toBe("XSS");
    expect(detectAttack({ message: "&#x3c;script&#x3e;" })?.kind).toBe("XSS");
    expect(detectAttack({ message: "＜script＞" })?.kind).toBe("XSS");
    expect(detectAttack({ name: "%250d%250aSet-Cookie" })?.kind).toBe("CRLF injection");
  });
  it("no false positives on real customer text (S2-04, A2-06)", () => {
    for (const message of [
      "Telefon: ikkinchi raqam +998 91 000 00 00",
      "Sana: 20-dekabr\nIzoh: achchiq bo'lmasin\nIsm: Ali",
      "Oila bilan kelamiz 👨‍👩‍👧 stol kerak 🇺🇿",
      "--- muhim ---",
      "Tom & Jerry, AT&T, 50% chegirma",
    ]) expect(detectAttack({ message }), message).toBeNull();
    for (const name of ["Иван -- у окна", "Abdulla o'g'li -- Toshkent", "O'tkir; Gʻani", "Шоҳруҳ <3"]) {
      expect(detectAttack({ name }), name).toBeNull();
    }
  });
  it("scans nested strings in structured fields", () => {
    expect(detectAttack({ items: [{ id: "a", qty: 1 }] }, { structuredFields: ["items"] })).toBeNull();
    expect(detectAttack({ items: [{ id: "<img src=x onerror=1>" }] }, { structuredFields: ["items"] })?.field).toBe("items.0.id");
    expect(detectAttack({ qty: { a: 1 } }, { stringFields: [], scalarFields: ["qty"] })?.kind).toBe("Tur almashtirish");
  });
});

describe("IP and origin", () => {
  it("TRUST_PROXY=0: uses the socket address Next puts in XFF; never a shared 'local' bucket (S1-05)", () => {
    vi.stubEnv("TRUST_PROXY", "0");
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-forwarded-for": "::ffff:192.0.2.1" }))).toBe("192.0.2.1");
    const a = clientIp(req({ "user-agent": "UA-A" }));
    const b = clientIp(req({ "user-agent": "UA-B" }));
    expect(a).toMatch(/^anon:[0-9a-f]{8}$/);
    expect(a).not.toBe(b);
    expect(a).not.toBe("local");
  });
  it("TRUST_PROXY=1: rightmost XFF only; X-Real-IP ignored unless TRUST_PROXY_HEADER (S1-04)", () => {
    vi.stubEnv("TRUST_PROXY", "1");
    expect(clientIp(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientIp(req({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientIp(req({ "x-real-ip": "198.51.100.1" }))).toMatch(/^anon:/);
    expect(clientIp(req({ "x-forwarded-for": "<script>" }))).toMatch(/^anon:/);
    vi.stubEnv("TRUST_PROXY_HOPS", "2");
    expect(clientIp(req({ "x-forwarded-for": "1.1.1.1, 203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    vi.stubEnv("TRUST_PROXY_HOPS", "");
    vi.stubEnv("TRUST_PROXY_HEADER", "x-real-ip");
    expect(clientIp(req({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "203.0.113.9" }))).toBe("198.51.100.1");
  });
  it("validates IPs strictly (A1-01)", () => {
    for (const ok of ["1.2.3.4", "255.255.255.255", "::1", "2001:db8::1"]) expect(isValidIp(ok), ok).toBe(true);
    for (const bad of ["999.1.1.1", "...", "1.2.3", ":::", "1.2.3.4.5", "abc", "", "01.2.3.4x"]) expect(isValidIp(bad), bad).toBe(false);
  });
  it("admin origin check: same origin ok, foreign/null/missing rejected", () => {
    const u = "https://admin.malikkarvon.uz/api/v1/admin/orders";
    const h = (o: Record<string, string>) => new Headers({ host: "admin.malikkarvon.uz", ...o });
    expect(adminOriginAllowed(h({ origin: "https://admin.malikkarvon.uz" }), u)).toBe(true);
    expect(adminOriginAllowed(h({ origin: "https://evil.example" }), u)).toBe(false);
    expect(adminOriginAllowed(h({ origin: "null" }), u)).toBe(false);
    expect(adminOriginAllowed(h({}), u)).toBe(false);
    expect(adminOriginAllowed(h({ "sec-fetch-site": "same-origin" }), u)).toBe(true);
  });
});

describe("rate limiting", () => {
  beforeEach(() => resetPublicRateLimits());
  it("sliding window limiter", () => {
    const rl = createRateLimiter({ windowMs: 1000, max: 2 });
    expect(rl.hit("k", 0)).toBe(false);
    expect(rl.hit("k", 10)).toBe(false);
    expect(rl.hit("k", 20)).toBe(true);
    expect(rl.retryAfterMs("k", 20)).toBeGreaterThan(0);
    expect(rl.hit("k", 1015)).toBe(false);
  });
  it("public: 5/min per IP, then 'ip'", () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) expect(hitRateLimit("9.9.9.9", "leads", now + i)).toBeNull();
    expect(hitRateLimit("9.9.9.9", "leads", now + 6)).toBe("ip");
    expect(hitRateLimit("9.9.9.9", "orders", now + 7)).toBeNull();
  });
  it("public global limit counts only accepted requests (A2-01)", () => {
    const now = 5_000_000;
    // junk: hitRateLimit never consumes the global bucket
    for (let i = 0; i < 500; i++) expect(hitRateLimit(`8.8.${i % 250}.${i >> 8}`, "g", now + i)).toBeNull();
    for (let i = 0; i < PUBLIC_GLOBAL_MAX; i++) expect(countAccepted("g", now + i)).toBeNull();
    expect(countAccepted("g", now + 1000)).toBe("global");
    expect(hitRateLimit("7.7.7.7", "g", now + 1001)).toBe("global");
    expect(hitRateLimit("7.7.7.7", "other", now + 1001)).toBeNull();
  });
});

describe("incidents and IP blocks (persisted)", () => {
  beforeEach(() => resetIncidentState());
  it("low-severity detections and non-IP keys never count towards a block", async () => {
    const meta = { ip: "203.0.113.60", userAgent: "ua", origin: "", path: "/x" };
    for (let i = 0; i < 4; i++) {
      resetIncidentState();
      expect((await recordIncident({ kind: "Tur almashtirish", field: "name", sample: "{}", severity: "low" }, meta)).blocked).toBe(false);
    }
    for (let i = 0; i < 4; i++) {
      resetIncidentState();
      expect((await recordIncident({ kind: "XSS", field: "name", sample: "<script>", severity: "high" }, { ...meta, ip: "anon:12345678" })).blocked).toBe(false);
    }
    expect(await isBlocked("anon:12345678")).toBe(false);
  });
  it("persists incidents and blocks the IP after 3 within an hour", async () => {
    const meta = { ip: "203.0.113.50", userAgent: "ua", origin: "", path: "/api/v1/public/leads" };
    const d = { kind: "XSS" as const, field: "name", sample: "<script>" };
    expect((await recordIncident(d, meta)).blocked).toBe(false);
    expect(await isBlocked(meta.ip)).toBe(false);
    await recordIncident(d, meta);
    resetIncidentState();
    expect((await recordIncident(d, meta)).blocked).toBe(true);
    const rows = await db.select().from(securityIncidents).where(eq(securityIncidents.ip, meta.ip));
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.blocked)).toBe(true);
    const [b] = await db.select().from(ipBlocks).where(eq(ipBlocks.ip, meta.ip));
    expect(b.until.getTime()).toBeGreaterThan(Date.now());
    resetIncidentState();
    expect(await isBlocked(meta.ip)).toBe(true);
    expect(await isBlocked("local")).toBe(false);
  });
});

describe("audit", () => {
  it("stores only changed keys and redacts secrets", async () => {
    const d = diffForAudit(
      { name: "A", price: 100, passwordHash: "x", updatedAt: new Date(1) },
      { name: "A", price: 120, passwordHash: "y", updatedAt: new Date(2) },
    );
    expect(d).toEqual({ before: { price: 100, passwordHash: "[redacted]" }, after: { price: 120, passwordHash: "[redacted]" } });
    await audit({ actor: null, actorLabel: "cli", action: "create", entity: "dishes", entityId: "d1", after: { name: "Osh", token: "t" } });
    const [row] = await db.select().from(auditLog).where(eq(auditLog.entityId, "d1"));
    expect(row.after).toEqual({ name: "Osh", token: "[redacted]" });
    expect(row.actorLabel).toBe("cli");
  });
});
