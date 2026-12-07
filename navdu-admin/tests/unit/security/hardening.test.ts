import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { sanitizeHtml, safeUrl } from "../../../src/server/security/html";
import { detectAttack } from "../../../src/server/security/ids";
import { clientIp } from "../../../src/server/security/ip";
import { isDuplicate, resetPublicRateLimits } from "../../../src/server/security/rate-limit";
import { open, seal } from "../../../src/server/security/secret-box";

afterEach(() => {
  vi.unstubAllEnvs();
  resetPublicRateLimits();
});

describe("Security Hardening: secret-box (AES-256-GCM)", () => {
  it("roundtrips with SECRET_BOX_KEY and rejects truncated tag / bad IV", () => {
    vi.stubEnv("SECRET_BOX_KEY", "test-secret-box-key-32-chars-minimum!");
    const sealed = seal("123456:ABC-bot-token");
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(open(sealed)).toBe("123456:ABC-bot-token");

    const [v, iv, tag, data] = sealed.split(":");
    // Truncated 4-byte GCM tag must be rejected
    const shortTag = Buffer.from(tag, "base64").subarray(0, 4).toString("base64");
    expect(open(`${v}:${iv}:${shortTag}:${data}`)).toBeNull();
    // Wrong IV length must be rejected
    const shortIv = Buffer.from(iv, "base64").subarray(0, 8).toString("base64");
    expect(open(`${v}:${shortIv}:${tag}:${data}`)).toBeNull();
  });

  it("fails closed in production when SECRET_BOX_KEY is missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SECRET_BOX_KEY", "");
    expect(() => seal("123456:secret")).toThrow(/SECRET_BOX_KEY/);
  });

  it("rejects plain: tokens in production when SECRET_BOX_KEY is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SECRET_BOX_KEY", "prod-key-configured-123456");
    const plain = `plain:${Buffer.from("leaked").toString("base64")}`;
    expect(open(plain)).toBeNull();
  });
});

describe("Security Hardening: HTML sanitizer & safeUrl", () => {
  it("preserves safe text-align on p/h2 while stripping arbitrary styles and scripts", () => {
    expect(sanitizeHtml('<p style="text-align: center">Markaz</p>')).toBe('<p style="text-align: center">Markaz</p>');
    expect(sanitizeHtml('<p style="color: red; background: url(javascript:1)">X</p>')).toBe("<p>X</p>");
    expect(sanitizeHtml('<div style="text-align: center">D</div>')).toBe("<div>D</div>");
    expect(sanitizeHtml('<script>alert(1)</script><img src="/img/a.webp" onerror="alert(1)">')).toBe('<img src="/img/a.webp">');
  });

  it("blocks protocol-relative URLs and insecure http img src", () => {
    expect(safeUrl("//evil.com/x", "href")).toBeNull();
    expect(safeUrl("/\\evil.com/x", "href")).toBeNull();
    expect(safeUrl("http://evil.com/x.png", "src")).toBeNull();
    expect(safeUrl("https://nsuni.uz/x.png", "src")).toBe("https://nsuni.uz/x.png");
    expect(safeUrl("/img/a.webp", "src")).toBe("/img/a.webp");
    expect(sanitizeHtml('<a href="//evil.com">click</a>')).toBe("<a>click</a>");
  });
});

describe("Security Hardening: IP spoofing & IDS ReDoS", () => {
  it("ignores spoofed X-Forwarded-For in production when TRUST_PROXY != 1", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TRUST_PROXY", "0");
    const r = new Request("https://admin.nsuni.uz/api/v1/public/leads", {
      headers: { "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8", "user-agent": "UA" },
    });
    expect(clientIp(r)).toMatch(/^anon:[0-9a-f]{8}$/);
  });

  it("handles 16 KB crafted <img payload without ReDoS (<50ms)", () => {
    const payload = "<img ".repeat(3200);
    const t0 = performance.now();
    expect(detectAttack({ message: payload })).toBeNull();
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it("isDuplicate does not infinitely extend TTL on replay", () => {
    const t0 = 1_000_000;
    expect(isDuplicate("k1", t0)).toBe(false);
    expect(isDuplicate("k1", t0 + 9 * 60_000)).toBe(true);
    // After 10 min from original t0, key expires even though it was hit at +9m
    expect(isDuplicate("k1", t0 + 10 * 60_000 + 1)).toBe(false);
  });
});
