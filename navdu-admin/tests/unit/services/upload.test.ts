import { describe, expect, it } from "vitest";
import { sniffImage, STORAGE_KEY_RE } from "../../../src/server/upload/sniff";

const bytes = (...parts: (number[] | string)[]) => {
  const out: number[] = [];
  for (const p of parts) out.push(...(typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p));
  while (out.length < 32) out.push(0);
  return new Uint8Array(out);
};

describe("sniffImage (magic bytes)", () => {
  it("detects allowed types", () => {
    expect(sniffImage(bytes([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniffImage(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]))?.mime).toBe("image/png");
    expect(sniffImage(bytes("RIFF", [0, 0, 0, 0], "WEBP"))?.mime).toBe("image/webp");
    expect(sniffImage(bytes([0, 0, 0, 0x1c], "ftyp", "avif"))?.mime).toBe("image/avif");
  });
  it("rejects svg/html/gif/pdf even if named .jpg", () => {
    expect(sniffImage(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffImage(bytes("<html><script>"))).toBeNull();
    expect(sniffImage(bytes("GIF89a"))).toBeNull();
    expect(sniffImage(bytes("%PDF-1.7"))).toBeNull();
    expect(sniffImage(bytes([0, 0, 0, 0x1c], "ftyp", "mp42"))).toBeNull();
    expect(sniffImage(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
  it("storage key whitelist blocks traversal", () => {
    expect(STORAGE_KEY_RE.test("2026/12/0f8fad5b-d9cb-469f-a165-70867728950e.webp")).toBe(true);
    expect(STORAGE_KEY_RE.test("2026/12/0f8fad5b-d9cb-469f-a165-70867728950e-thumb.webp")).toBe(true);
    expect(STORAGE_KEY_RE.test("../../etc/passwd")).toBe(false);
    expect(STORAGE_KEY_RE.test("2026/12/../../x.webp")).toBe(false);
    expect(STORAGE_KEY_RE.test("2026/13/0f8fad5b-d9cb-469f-a165-70867728950e.svg")).toBe(false);
  });
});
