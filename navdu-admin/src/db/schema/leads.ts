/** Arizalar (saytdagi qabul/aloqa formasi) va yillik raqam hisoblagichi. */
import { boolean, check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { LANGS, editable, inList, pk } from "./_shared";
import { users } from "./auth";
import { LEAD_KINDS, LEAD_STATUSES } from "./types";

export const leads = pgTable(
  "leads",
  {
    id: pk(),
    /** "AR-2026-000001" — nextLeadNumber() bilan. */
    number: text("number").notNull(),
    kind: text("kind", { enum: LEAD_KINDS }).notNull().default("admission"),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    /** Qabul bosqichi (bachelor/master/...) — erkin matn. */
    level: text("level"),
    subject: text("subject"),
    message: text("message").notNull().default(""),
    lang: text("lang", { enum: LANGS }).notNull().default("uz"),
    sourcePath: text("source_path"),
    status: text("status", { enum: LEAD_STATUSES }).notNull().default("new"),
    /** Xodim izohi (ichki). */
    note: text("note"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    ip: text("ip"),
    userAgent: text("user_agent"),
    telegramSent: boolean("telegram_sent").notNull().default(false),
    ...editable,
  },
  (t) => [
    uniqueIndex("leads_number_uq").on(t.number),
    index("leads_status_idx").on(t.status, t.createdAt),
    index("leads_created_idx").on(t.createdAt),
    index("leads_phone_idx").on(t.phone),
    check("leads_kind_chk", inList(t.kind, LEAD_KINDS)),
    check("leads_status_chk", inList(t.status, LEAD_STATUSES)),
    check("leads_lang_chk", inList(t.lang, LANGS)),
  ],
);

export const leadCounters = pgTable("lead_counters", {
  year: integer("year").primaryKey(),
  last: integer("last").notNull().default(0),
});

/** Minimal bajaruvchi interfeysi: drizzle db yoki tranzaksiya (pg va PGlite). */
type SqlExecutor = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

export const formatLeadNumber = (year: number, n: number) => `AR-${year}-${String(n).padStart(6, "0")}`;

/**
 * Keyingi ariza raqami (atomar, yil bo'yicha qayta boshlanadi, Asia/Tashkent). INSERT bilan bitta tranzaksiyada chaqiring:
 * `await db.transaction(async (tx) => { const number = await nextLeadNumber(tx); await tx.insert(leads).values({ number, ... }) })`
 */
export async function nextLeadNumber(exec: SqlExecutor, at: Date = new Date()): Promise<string> {
  const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Tashkent" }).format(at));
  const res = await exec.execute(
    sql`insert into lead_counters (year, last) values (${year}, 1)
        on conflict (year) do update set last = lead_counters.last + 1
        returning last`,
  );
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as { last: number | string }[];
  return formatLeadNumber(year, Number(rows[0].last));
}
