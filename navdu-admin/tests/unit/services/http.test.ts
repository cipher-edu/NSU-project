import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
  assertVersion,
  cachedJson,
  escapeLike,
  list,
  ok,
  parseBody,
  parseListQuery,
  route,
  toErrorResponse,
  versionFromIfMatch,
} from "../../../src/server/http";

const sortable = ["createdAt", "name"] as const;

describe("parseListQuery", () => {
  it("defaults", () => {
    const q = parseListQuery(new URLSearchParams(""), { sortable, defaultSort: "-createdAt" });
    expect(q).toEqual({ page: 1, size: 20, sort: [{ field: "createdAt", dir: "desc" }], q: undefined, filter: {}, deleted: undefined });
  });
  it("caps size at 100", () => {
    expect(parseListQuery(new URLSearchParams("size=1000"), { sortable }).size).toBe(100);
  });
  it("rejects bad page", () => {
    expect(() => parseListQuery(new URLSearchParams("page=abc"), { sortable })).toThrow(ValidationError);
    expect(() => parseListQuery(new URLSearchParams("page=0"), { sortable })).toThrow(ValidationError);
  });
  it("rejects non-whitelisted sort (no SQL injection via sort)", () => {
    expect(() => parseListQuery(new URLSearchParams("sort=password"), { sortable })).toThrow(ValidationError);
    expect(() => parseListQuery(new URLSearchParams("sort=name;drop table x"), { sortable })).toThrow(ValidationError);
  });
  it("multi sort", () => {
    expect(parseListQuery(new URLSearchParams("sort=name,-createdAt"), { sortable }).sort).toEqual([
      { field: "name", dir: "asc" },
      { field: "createdAt", dir: "desc" },
    ]);
  });
  it("filters: whitelisted only", () => {
    const q = parseListQuery(new URLSearchParams("filter[status]=new,confirmed&q=  osh  "), { sortable, filterable: ["status"] });
    expect(q.filter).toEqual({ status: "new,confirmed" });
    expect(q.q).toBe("osh");
    expect(() => parseListQuery(new URLSearchParams("filter[secret]=1"), { sortable, filterable: ["status"] })).toThrow(ValidationError);
    expect(() => parseListQuery(new URLSearchParams("filter=1"), { sortable })).toThrow(ValidationError);
  });
  it("deleted only when allowed", () => {
    expect(() => parseListQuery(new URLSearchParams("deleted=only"), { sortable })).toThrow(ValidationError);
    expect(parseListQuery(new URLSearchParams("deleted=only"), { sortable, allowDeleted: true }).deleted).toBe("only");
  });
  it("accepts a plain record (Server Actions)", () => {
    expect(parseListQuery({ page: "2", size: "5" }, { sortable }).page).toBe(2);
  });
  it("escapeLike", () => {
    expect(escapeLike("50%_a\\")).toBe("50\\%\\_a\\\\");
  });
});

describe("envelopes", () => {
  it("ok / list", async () => {
    expect(await ok({ a: 1 }).json()).toEqual({ data: { a: 1 } });
    const r = list([1], { page: 1, size: 20, total: 1 });
    expect(await r.json()).toEqual({ data: [1], meta: { page: 1, size: 20, total: 1 } });
  });
  it("maps typed errors to status + envelope", async () => {
    const r = toErrorResponse(new ValidationError("bad", { name: "required" }), "rid");
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: { code: "VALIDATION", message: "bad", fields: { name: "required" }, requestId: "rid" } });
    expect(toErrorResponse(new NotFoundError()).status).toBe(404);
    expect(toErrorResponse(new ConflictError()).status).toBe(409);
    expect(toErrorResponse(new AppError("RATE_LIMIT", "x")).status).toBe(429);
  });
  it("unknown errors → 500 without leaking", async () => {
    const r = toErrorResponse(new Error("password=hunter2 at /srv/app.js:1"));
    expect(r.status).toBe(500);
    const body = JSON.stringify(await r.json());
    expect(body).not.toContain("hunter2");
    expect(body).not.toContain("app.js");
  });
  it("duck-typed auth errors (B2 AuthError) map by code", () => {
    expect(toErrorResponse(Object.assign(new Error("no"), { code: "FORBIDDEN" })).status).toBe(403);
    expect(toErrorResponse(Object.assign(new Error("no"), { code: "UNAUTHORIZED" })).status).toBe(401);
  });
  it("postgres unique violation → 409", () => {
    expect(toErrorResponse(Object.assign(new Error("dup key value"), { code: "23505" })).status).toBe(409);
  });
});

describe("route()", () => {
  it("adds request id and catches errors", async () => {
    const h = route<{ id: string }>(async ({ params }) => {
      if (params.id === "x") throw new Error("boom secret");
      return ok({ id: params.id });
    });
    const good = await h(new Request("http://t/api"), { params: Promise.resolve({ id: "1" }) });
    expect(good.status).toBe(200);
    expect(good.headers.get("x-request-id")).toMatch(/[0-9a-f-]{36}/);
    const bad = await h(new Request("http://t/api"), { params: Promise.resolve({ id: "x" }) });
    expect(bad.status).toBe(500);
    const body = await bad.json();
    expect(body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(body)).not.toContain("secret");
    expect(body.error.requestId).toBe(bad.headers.get("x-request-id"));
  });
});

describe("parseBody", () => {
  const schema = z.object({ name: z.string().min(2), qty: z.number().int().positive() });
  const req = (body: string, ct = "application/json") => new Request("http://t", { method: "POST", body, headers: { "content-type": ct } });
  it("valid", async () => {
    expect(await parseBody(req('{"name":"ab","qty":1}'), schema)).toEqual({ name: "ab", qty: 1 });
  });
  it("field errors", async () => {
    const e = await parseBody(req('{"name":"a","qty":-1}'), schema).catch((x) => x);
    expect(e).toBeInstanceOf(ValidationError);
    expect(Object.keys(e.fields)).toEqual(["name", "qty"]);
  });
  it("bad json / content type / size", async () => {
    await expect(parseBody(req("{"), schema)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(parseBody(req("{}", "text/plain"), schema)).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    await expect(parseBody(req(JSON.stringify({ name: "x".repeat(200) })), schema, { maxBytes: 100 })).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });
});

describe("optimistic lock", () => {
  it("version", () => {
    expect(() => assertVersion(2, { version: 2 })).not.toThrow();
    expect(() => assertVersion(1, { version: 2 })).toThrow(ConflictError);
    expect(() => assertVersion(undefined, { version: 2 })).toThrow(ValidationError);
  });
  it("updatedAt", () => {
    const d = new Date("2026-01-01T00:00:00Z");
    expect(() => assertVersion(d.toISOString(), { updatedAt: d })).not.toThrow();
    expect(() => assertVersion("2025-01-01T00:00:00Z", { updatedAt: d })).toThrow(ConflictError);
  });
  it("If-Match", () => {
    expect(versionFromIfMatch(new Request("http://t", { headers: { "if-match": 'W/"7"' } }))).toBe(7);
    expect(versionFromIfMatch(new Request("http://t"))).toBeUndefined();
  });
});

describe("cachedJson", () => {
  it("ETag + 304", async () => {
    const r1 = cachedJson(new Request("http://t"), { data: [1] });
    expect(r1.status).toBe(200);
    expect(r1.headers.get("cache-control")).toContain("public");
    const etag = r1.headers.get("etag")!;
    const r2 = cachedJson(new Request("http://t", { headers: { "if-none-match": etag } }), { data: [1] });
    expect(r2.status).toBe(304);
    expect(await r2.text()).toBe("");
  });
});
