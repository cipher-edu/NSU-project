import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { urlError, looksLikeScriptUrl, zPhone } from "../../../src/server/services/schemas";

describe("URL allowlist (S2-01/02/03/06)", () => {
  it.each(["/pages/about", "/img/a.webp", "https://nsuni.uz/x", "tel:+998901234567", "mailto:info@nsu.uz", "#top", "http://example.com"])("href ok: %s", (v) => {
    expect(urlError(v, "href")).toBeNull();
  });
  it.each(["javascript:alert(1)", "JaVa\tscript:alert(1)", "java\u0000script:x", "data:text/html,x", "//evil.com", "/\\evil.com", "vbscript:x", "ftp://x", "https://user:pw@x.uz", "/a b"])("href rejected: %s", (v) => {
    expect(urlError(v, "href")).not.toBeNull();
  });
  it("images: NavDU site paths or https only", () => {
    for (const ok of ["/img/x.webp", "/nsu/logo.png", "/uploads/2026/12/a.webp", "/tg/1.jpg", "https://nsuni.uz/x.webp"]) {
      expect(urlError(ok, "image"), ok).toBeNull();
    }
    expect(urlError("/images/x.webp", "image")).not.toBeNull();
    expect(urlError("http://nsuni.uz/x.webp", "image")).not.toBeNull();
    expect(urlError("javascript:alert(1)", "image")).not.toBeNull();
  });
  it("free text: script and protocol-relative URLs detected after stripping hidden chars", () => {
    expect(looksLikeScriptUrl(" jav\u200bascript:alert(1)")).toBe(true);
    expect(looksLikeScriptUrl("//evil.com/phish")).toBe(true);
    expect(looksLikeScriptUrl("/\\evil.com/phish")).toBe(true);
    expect(looksLikeScriptUrl("Bizga qo'ng'iroq qiling")).toBe(false);
  });
});

describe("phone validation", () => {
  it("phone: 9–15 digits", () => {
    expect(zPhone.safeParse("+998 (90) 123-45-67").success).toBe(true);
    expect(zPhone.safeParse("90 123 45 67").success).toBe(true);
    for (const v of ["+()- ", "12345678", "+1234567890123456", "abc123456789"]) expect(zPhone.safeParse(v).success).toBe(false);
  });
});
