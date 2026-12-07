import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createCrudService } from "../../../src/server/services/crud";
import type { Actor, AuditEntry, Db, ServiceDeps } from "../../../src/server/services/types";
import { ForbiddenError } from "../../../src/server/http/errors";
import { parseListQuery } from "../../../src/server/http/query";

const items = pgTable("items", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: jsonb("name").$type<{ uz: string; ru: string; en: string }>().notNull(),
  code: text("code").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
});

const owner: Actor = { userId: "u-owner", role: "owner" };
const operator: Actor = { userId: "u-op", role: "operator" };

let db: Db;
const audits: AuditEntry[] = [];

const deps: ServiceDeps = {
  authorize: (a, perm) => {
    if (a.role === "operator" && !perm.endsWith(".read")) throw new ForbiddenError();
  },
  audit: async (e) => {
    audits.push(e);
  },
  db: () => db,
};

const i18n = z.object({ uz: z.string().min(1), ru: z.string().default(""), en: z.string().default("") });
const createSchema = z.object({ name: i18n, code: z.string().min(1), active: z.boolean().optional() });
const svc = createCrudService({
  table: items,
  entity: "item",
  resource: "items",
  createSchema,
  updateSchema: createSchema.partial(),
  sortable: { createdAt: items.createdAt, code: items.code },
  defaultSort: "code",
  filterable: { active: items.active },
  searchable: [items.name, items.code],
  deps,
});

const q = (s = "") => parseListQuery(new URLSearchParams(s), { sortable: svc.sortable, filterable: svc.filterable, defaultSort: "code", allowDeleted: true });

beforeAll(async () => {
  const pg = new PGlite();
  await pg.exec(`create table items (
    id uuid primary key default gen_random_uuid(), name jsonb not null, code text not null,
    active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
    deleted_at timestamptz, version integer not null default 1)`);
  db = drizzle(pg) as unknown as Db;
});

beforeEach(async () => {
  await db.delete(items);
  audits.length = 0;
  await svc.create(owner, { name: { uz: "Matematika" }, code: "a1" });
  await svc.create(owner, { name: { uz: "Tarix", ru: "История" }, code: "a2", active: false });
  await svc.create(owner, { name: { uz: "Fizika" }, code: "b1" });
});

describe("crud factory: permissions & list features", () => {
  it("permission check (operator cannot write)", async () => {
    await expect(svc.create(operator, { name: { uz: "x" }, code: "z" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("search in i18n jsonb (uz/ru/en), escape wildcards", async () => {
    expect((await svc.list(owner, q("q=история"))).data.map((r) => r.code)).toEqual(["a2"]);
    expect((await svc.list(owner, q("q=%"))).meta.total).toBe(0);
  });
  it("filter boolean + sort + pagination", async () => {
    expect((await svc.list(owner, q("filter[active]=false"))).data.map((r) => r.code)).toEqual(["a2"]);
    const p = await svc.list(owner, q("sort=-code&size=2&page=2"));
    expect(p.data.map((r) => r.code)).toEqual(["a1"]);
    expect(p.meta).toEqual({ page: 2, size: 2, total: 3 });
  });
  it("bad filter value → validation", async () => {
    await expect(svc.list(owner, q("filter[active]=maybe"))).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("crud factory: versioning, soft delete, audit", () => {
  it("update increments version; stale version → 409", async () => {
    const r = (await svc.list(owner, q())).data[0];
    const u = await svc.update(owner, r.id, { version: r.version, code: "a1x" });
    expect(u.version).toBe(r.version + 1);
    await expect(svc.update(owner, r.id, { version: r.version, code: "stale" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
  it("validation errors carry fields", async () => {
    await expect(svc.create(owner, { name: { uz: "" }, code: "" })).rejects.toMatchObject({ code: "VALIDATION", fields: expect.any(Object) });
  });
  it("soft delete hides row; restore brings it back; audit written", async () => {
    const r = (await svc.list(owner, q())).data[0];
    await svc.remove(owner, r.id);
    expect((await svc.list(owner, q())).meta.total).toBe(2);
    expect((await svc.list(owner, q("deleted=only"))).meta.total).toBe(1);
    await svc.restore(owner, r.id);
    expect((await svc.list(owner, q())).meta.total).toBe(3);
    expect(audits.some((a) => a.action === "item.delete")).toBe(true);
    expect(audits.some((a) => a.action === "item.restore")).toBe(true);
  });
  it("update audit stores diff only", async () => {
    const r = (await svc.list(owner, q())).data[0];
    audits.length = 0;
    await svc.update(owner, r.id, { version: r.version, code: "new-code" });
    expect(audits[0].action).toBe("item.update");
    expect(audits[0].after).toMatchObject({ code: "new-code" });
  });
  it("invalid uuid → 404 (no SQL error)", async () => {
    await expect(svc.get(owner, "not-a-uuid")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
