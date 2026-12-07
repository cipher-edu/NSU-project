import { describe, expect, it } from "vitest";
import { safeNextPath } from "../../../src/server/auth/redirect";

describe("safeNextPath (S1-09, S2-03)", () => {
  it("keeps internal paths with query and hash", () => {
    expect(safeNextPath("/orders?filter[status]=new#top")).toBe("/orders?filter[status]=new#top");
    expect(safeNextPath("/")).toBe("/");
  });
  it.each([
    "//evil.com",
    "/\\evil.com",
    "/\\/evil.com",
    "https://evil.com",
    "http:/evil.com",
    "javascript:alert(1)",
    "/\u000b/evil.com",
    "/a\u0000b",
    "/%2F%2Fevil.com",
    "/%5Cevil.com",
    "/login",
    "/login?next=/x",
    "/api/v1/admin/me",
    "",
    "x".repeat(600),
  ])("rejects %j", (v) => {
    expect(safeNextPath(v)).toBe("/");
  });
  it("rejects non-strings", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(new Blob([]) as unknown)).toBe("/");
  });
});
