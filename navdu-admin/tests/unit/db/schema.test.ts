import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq, isNull, sql } from "drizzle-orm";
import * as schema from "../../../src/db/schema";
import { formatLeadNumber, nextLeadNumber } from "../../../src/db/schema";
import type { CliDb } from "../../../src/db/seed/connect";
import { upsert } from "../../../src/db/seed/util";

let client: PGlite;
let db: CliDb;

beforeAll(async () => {
  client = new PGlite();
  const d = drizzle(client, { schema });
  await migrate(d, { migrationsFolder: "drizzle" });
  db = d as unknown as CliDb;
}, 60_000);

afterAll(async () => {
  await client?.close();
});

describe("NavDU migratsiyalari", () => {
  it("barcha 15 ta jadval va partial unique indekslar yaratiladi", async () => {
    const r = await client.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
    );
    expect(r.rows[0].n).toBeGreaterThanOrEqual(15);
  });
});

describe("ariza raqami (nextLeadNumber)", () => {
  it("AR-YYYY-000001 formatida, ketma-ket va yil bo'yicha alohida", async () => {
    const at = new Date("2026-06-01T10:00:00Z");
    const a = await nextLeadNumber(db, at);
    const b = await nextLeadNumber(db, at);
    expect(a).toBe("AR-2026-000001");
    expect(b).toBe("AR-2026-000002");
    expect(await nextLeadNumber(db, new Date("2027-01-01T00:00:00Z"))).toBe("AR-2027-000001");
    expect(formatLeadNumber(2026, 1234567)).toBe("AR-2026-1234567");
  });

  it("Toshkent vaqti bo'yicha yil (31-dekabr 20:00 UTC = 1-yanvar)", async () => {
    expect(await nextLeadNumber(db, new Date("2027-12-31T20:00:00Z"))).toMatch(/^AR-2028-/);
  });

  it("parallel chaqiruvlar takrorlanmaydi", async () => {
    const at = new Date("2030-03-03T00:00:00Z");
    const nums = await Promise.all(Array.from({ length: 20 }, () => nextLeadNumber(db, at)));
    expect(new Set(nums).size).toBe(20);
  });
});

describe("check constraintlar va partial unique (soft-delete reuse)", () => {
  it("noto'g'ri status/path rad etiladi", async () => {
    const empty = { title: "", lead: "", date: "", tag: "", desc: "", nav: null, html: "" };
    const draft = { uz: empty, ru: empty, en: empty };
    await expect(db.insert(schema.pages).values({ path: "no-leading-slash", draft })).rejects.toThrow();
    await expect(db.insert(schema.pages).values({ path: "/bad-status", status: "bogus" as never, draft })).rejects.toThrow();
  });

  it("soft-deleted page path can be reused by a new live page", async () => {
    const empty = { title: "Test", lead: "", date: "", tag: "", desc: "", nav: null, html: "" };
    const draft = { uz: empty, ru: empty, en: empty };
    const [p1] = await db.insert(schema.pages).values({ path: "/reuse-test", draft }).returning();
    await expect(db.insert(schema.pages).values({ path: "/reuse-test", draft })).rejects.toThrow();
    await db.update(schema.pages).set({ deletedAt: new Date() }).where(eq(schema.pages.id, p1.id));
    const [p2] = await db.insert(schema.pages).values({ path: "/reuse-test", draft }).returning();
    expect(p2.id).not.toBe(p1.id);
  });

  it("settings: kalit takrorlanmaydi", async () => {
    await db.insert(schema.settings).values({ key: "t.k", value: 1 });
    await expect(db.insert(schema.settings).values({ key: "t.k", value: 2 })).rejects.toThrow();
  });
});

describe("seed upsert (partial unique targetWhere)", () => {
  it("version = 1 yangilanadi, admin tahrirlagan (version > 1) saqlanadi", async () => {
    const empty = (uz: string) => ({ uz, ru: "", en: "" });
    const row = (t: string) => ({
      slug: "u1",
      channel: "admin" as const,
      date: new Date("2026-12-01T00:00:00Z"),
      title: empty(t),
      lead: empty(""),
      html: empty(""),
    });
    await upsert(db, schema.news, [row("N1")], schema.news.slug, { targetWhere: isNull(schema.news.deletedAt) });
    await upsert(db, schema.news, [row("N1b")], schema.news.slug, { targetWhere: isNull(schema.news.deletedAt) });
    let [r] = await db.select().from(schema.news).where(eq(schema.news.slug, "u1"));
    expect(r.title.uz).toBe("N1b");

    await db.update(schema.news).set({ title: empty("Admin"), version: sql`${schema.news.version} + 1` }).where(eq(schema.news.slug, "u1"));
    await upsert(db, schema.news, [row("Seed")], schema.news.slug, { targetWhere: isNull(schema.news.deletedAt) });
    [r] = await db.select().from(schema.news).where(eq(schema.news.slug, "u1"));
    expect(r.title.uz).toBe("Admin");
  });
});
