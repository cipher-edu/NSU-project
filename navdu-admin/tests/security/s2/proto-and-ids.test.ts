/**
 * S2 security review — input handling regression tests (pure functions only, no DB, no network).
 * Run: npx vitest run tests/security/s2
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { detectAttack, scanString } from "../../../src/server/security/ids";
import { parseListQuery } from "../../../src/server/http/query";
import { sniffImage, STORAGE_KEY_RE } from "../../../src/server/upload/sniff";

describe("prototype pollution via JSON + zod record", () => {
  it("__proto__ in JSON body does not pollute Object.prototype", () => {
    const raw = JSON.parse('{"props":{"__proto__":{"polluted":"yes"},"t":"ok"}}');
    const out = z.object({ props: z.record(z.string(), z.unknown()) }).parse(raw);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(out.props)).toEqual(["t"]);
    expect(JSON.stringify(out.props)).toBe('{"t":"ok"}');
  });
});

describe("list query whitelist", () => {
  const opts = { sortable: ["sortOrder"], filterable: ["isActive"] };
  it.each(["sortOrder;drop table faq", "-(select 1)", "sortOrder desc", "__proto__", "constructor"])("rejects sort %s", (s) => {
    expect(() => parseListQuery(new URLSearchParams({ sort: s }), opts)).toThrow();
  });
  it.each(["filter[__proto__]", "filter[constructor]", "filter[isActive][0]", "filter[is Active]"])("rejects %s", (k) => {
    expect(() => parseListQuery(new URLSearchParams({ [k]: "1" }), opts)).toThrow();
  });
});

describe("IDS false positives on real Uzbek/Russian input (S2-05)", () => {
  // Legitimate customer texts — must pass (fixed by B2: S2-04 / A2-06).
  const multiline = [
    "Sana: 20-dekabr, kechqurun soat 19:00 da kelamiz", // forged-line rule
    "Izoh: achchiq bo'lmasin",
    "Buyurtma: 2 ta osh, 1 ta somsa",
    "Oila bilan kelamiz 👨‍👩‍👧 iltimos stol tayyorlab qo'ying", // ZWJ emoji
  ];
  const singleLine = [
    "Abdulla o'g'li -- Toshkent", // "--" rule
    "Ресторан — стол на 6 человек -- у окна",
  ];
  it.each(multiline)("multiline note passes: %s", (t) => {
    expect(scanString("note", t, true)).toBeNull();
  });
  it.each(singleLine)("single-line passes: %s", (t) => {
    expect(scanString("name", t, false)).toBeNull();
  });
  it.each(["O'g'iloy", "Ғулом Абдуллаев", "Ҳамма нарса яхши бўлсин", "Shoʻrva va gʻijduvon kabob", "Можно без лука? Спасибо!"])("clean text passes: %s", (t) => {
    expect(scanString("note", t, true)).toBeNull();
    expect(scanString("name", t, false)).toBeNull();
  });
});

describe("IDS bypasses (S2-05) — fixed by B2 (iterative decode + NFKC + entities)", () => {
  it("double URL-encoding is detected", () => {
    expect(scanString("note", "%253Cscript%253Ealert(1)%253C/script%253E", true)).not.toBeNull();
  });
  it("HTML entity / fullwidth variants are detected in multiline fields", () => {
    expect(scanString("note", "&lt;script&gt;alert(1)&lt;/script&gt;", true)).not.toBeNull();
    expect(scanString("note", "＜script＞alert(1)＜/script＞", true)).not.toBeNull();
  });
  it("case variants are detected", () => {
    expect(scanString("note", "<ScRiPt>alert(1)</sCrIpT>", true)).not.toBeNull();
    expect(scanString("note", "JaVaScRiPt:alert(1)", true)).not.toBeNull();
  });
  it("nested object in structured field scanned", () => {
    expect(detectAttack({ items: [{ id: "<script>" }] }, { structuredFields: ["items"] })).not.toBeNull();
  });
});

describe("upload sniffing", () => {
  const pad = (b: number[]) => Uint8Array.from([...b, ...new Array(16).fill(0)]);
  it("rejects SVG/HTML/GIF/PDF", () => {
    for (const s of ["<svg xmlns='http://www.w3.org/2000/svg'>", "<!DOCTYPE html><script>", "GIF89a........", "%PDF-1.7......."]) {
      expect(sniffImage(new TextEncoder().encode(s.padEnd(32, " ")))).toBeNull();
    }
  });
  it("JPEG magic + HTML tail is accepted by sniff (relies on sharp re-encode + nosniff/CSP)", () => {
    const poly = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode("<html><script>alert(1)</script>")]);
    expect(sniffImage(poly)?.mime).toBe("image/jpeg");
  });
  it.each(["../etc/passwd", "2026/12/../../x.jpg", "2026/12/abc.svg", "2026/12/00000000-0000-0000-0000-000000000000.html", "2026%2F12%2Fx.jpg"])("storage key regex rejects %s", (k) => {
    expect(STORAGE_KEY_RE.test(k)).toBe(false);
  });
  void pad;
});
