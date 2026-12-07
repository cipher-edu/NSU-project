/**
 * Arizalar (leads). Sayt formasi → `publicCreateLead` (raqam `AR-YYYY-NNNNNN` lead_counters orqali, o'sha tranzaksiyada) +
 * Telegram xabarnoma (`telegram.notify` sozlamasi; xato bo'lsa ham ariza saqlanadi, `telegramSent` = false qoladi).
 * Admin: ro'yxat/filtr, holat, izoh, CSV. Ruxsat: leads.read / leads.update / leads.delete (yaratish — faqat saytdan).
 */
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { LANGS, LEAD_KINDS, LEAD_STATUSES, leads, nextLeadNumber, type Lead } from "../../db/schema";
import { ValidationError } from "../http/errors";
import { escapeLike } from "../http/query";
import { parseInput } from "../http/validation";
import { cleanLine, cleanMultiline, quoteBlock } from "../security/sanitize";
import { sendTelegramVia, tashkentTime } from "../security/telegram";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { telegramConfig } from "./settings";
import { zId, zPhone, zText } from "./schemas";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

export const LEAD_STATUS_LABEL: Record<(typeof LEAD_STATUSES)[number], string> = { new: "Yangi", in_progress: "Jarayonda", done: "Bajarildi", rejected: "Rad etildi" };
export const LEAD_KIND_LABEL: Record<(typeof LEAD_KINDS)[number], string> = { admission: "Qabul", contact: "Murojaat" };

/* ───────── public ───────── */

/** POST /api/v1/public/leads body. `website` — honeypot (must stay empty). */
export const zPublicLead = z.object({
  kind: z.enum(LEAD_KINDS).default("admission"),
  name: z.string().trim().min(2, "Ism kamida 2 ta belgi").max(100),
  phone: zPhone,
  email: z.string().trim().max(200).regex(/^$|^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/, "Email noto'g'ri").optional(),
  level: zText(60).optional(),
  subject: zText(200).optional(),
  message: z.string().max(3000).default(""),
  lang: z.enum(LANGS).default("uz"),
  sourcePath: z.string().trim().max(300).regex(/^$|^\/[^\s<>"'`\\]*$/, "Yo'l noto'g'ri").optional(),
  website: z.string().max(200).optional(),
});
export type PublicLeadInput = z.output<typeof zPublicLead>;

/** Lead → Telegram text (plain, injection-safe: every user line cleaned, message quoted). */
export function leadTelegramText(l: Lead): string {
  return [
    `📩 Yangi ariza ${l.number} (${LEAD_KIND_LABEL[l.kind] ?? l.kind})`,
    `Ism: ${cleanLine(l.name, 100)}`,
    `Telefon: ${cleanLine(l.phone, 30)}`,
    l.email ? `Email: ${cleanLine(l.email, 100)}` : "",
    l.level ? `Bosqich: ${cleanLine(l.level, 60)}` : "",
    l.subject ? `Mavzu: ${cleanLine(l.subject, 200)}` : "",
    `Til: ${l.lang}`,
    l.sourcePath ? `Sahifa: ${cleanLine(l.sourcePath, 200)}` : "",
    l.message ? `Xabar:\n${quoteBlock(l.message, 1500)}` : "",
    `Vaqt: ${tashkentTime(l.createdAt.getTime())}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Sends the Telegram notification and marks `telegramSent`. Never throws. */
export async function notifyLead(lead: Lead, db: Db = deps.db()): Promise<boolean> {
  try {
    const cfg = await telegramConfig(db);
    if (!cfg) return false;
    const ok = await sendTelegramVia(cfg.token, cfg.chatId, leadTelegramText(lead));
    if (ok) await db.update(leads).set({ telegramSent: true }).where(eq(leads.id, lead.id));
    return ok;
  } catch {
    return false;
  }
}

/**
 * Creates a site lead: number from lead_counters in the same transaction, audit (system), then Telegram (awaited, ≤5 s,
 * failures ignored). Returns `{ number }`. Caller (route) handles honeypot/IDS/rate-limit/dedupe.
 */
export async function publicCreateLead(body: PublicLeadInput, meta: { ip: string | null; userAgent: string | null }): Promise<{ number: string }> {
  const db = deps.db();
  const row = await db.transaction(async (txx) => {
    const tx = txx as Db;
    const number = await nextLeadNumber(tx);
    const [r] = await tx
      .insert(leads)
      .values({
        number,
        kind: body.kind,
        name: cleanLine(body.name, 100),
        phone: cleanLine(body.phone, 25),
        email: body.email ? cleanLine(body.email, 200) : null,
        level: body.level ? cleanLine(body.level, 60) : null,
        subject: body.subject ? cleanLine(body.subject, 200) : null,
        message: cleanMultiline(body.message ?? "", 3000),
        lang: body.lang,
        sourcePath: body.sourcePath || null,
        status: "new",
        ip: meta.ip?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        telegramSent: false,
      })
      .returning();
    await deps.audit({ actor: null, action: "leads.create", entity: "leads", entityId: r.id, after: { number, kind: r.kind, lang: r.lang, sourcePath: r.sourcePath }, ip: meta.ip }, tx);
    return r;
  });
  await notifyLead(row, db);
  return { number: row.number };
}

/* ───────── admin ───────── */

/** Admin DTO: userAgent never returned; ip only for owner. */
export type LeadDTO = Omit<Lead, "userAgent" | "ip"> & { ip?: string | null };
const toDTO = (r: Lead, actor?: Actor): LeadDTO => {
  const rest: Partial<Lead> = { ...r };
  delete rest.userAgent;
  delete rest.ip;
  const ip = r.ip;
  return (actor?.role === "owner" ? { ...rest, ip } : rest) as LeadDTO;
};

const zLeadUpdate = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  note: z.string().max(5000).nullable().optional(),
  assignedTo: zId.nullable().optional(),
});

const crud = createCrudService({
  table: leads,
  entity: "leads",
  resource: "leads",
  createSchema: z.never(),
  updateSchema: zLeadUpdate,
  sortable: { createdAt: leads.createdAt, updatedAt: leads.updatedAt, status: leads.status, number: leads.number, name: leads.name },
  defaultSort: "-createdAt",
  filterable: { status: leads.status, kind: leads.kind, lang: leads.lang, level: leads.level, assignedTo: leads.assignedTo, telegramSent: leads.telegramSent },
  customFilters: {
    /** filter[from]=YYYY-MM-DD (Tashkent day start) */
    from: (raw) => sql`${leads.createdAt} >= ${tashkentDayStart(raw)}`,
    /** filter[to]=YYYY-MM-DD (inclusive) */
    to: (raw) => sql`${leads.createdAt} < ${new Date(tashkentDayStart(raw).getTime() + 86_400_000)}`,
  },
  searchable: [leads.number, leads.name, leads.email, leads.subject, leads.message],
  phoneSearch: [leads.phone],
  toDTO,
  prepareUpdate: (input) => ({ ...input, ...(input.note !== undefined ? { note: input.note === null ? null : cleanMultiline(input.note, 5000) || null } : {}) }),
  revalidate: false,
  deps,
});

function tashkentDayStart(raw: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) throw new ValidationError("Sana formati noto'g'ri (YYYY-MM-DD)", { date: "YYYY-MM-DD formatida kiriting" });
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(`${raw}T00:00:00+05:00`);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1970 || mo < 1 || mo > 12 || da < 1 || da > 31) {
    throw new ValidationError("Sana noto'g'ri", { date: "Mavjud sanani kiriting" });
  }
  const check = new Date(Date.UTC(y, mo - 1, da));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== da) {
    throw new ValidationError("Sana noto'g'ri", { date: "Mavjud sanani kiriting" });
  }
  return d;
}

const zStatus = z.object({ status: z.enum(LEAD_STATUSES), version: z.coerce.number().int().min(0) });
const zNote = z.object({ note: z.string().max(5000).nullable(), version: z.coerce.number().int().min(0) });

export const leadsService = {
  ...crud,
  /** Admin creation is not supported (leads come from the site). */
  create: undefined,
  /**
   * List: `ListQuery` — sort: createdAt, updatedAt, status, number, name; filter: status, kind, lang, level, assignedTo, telegramSent,
   * from/to (YYYY-MM-DD, Tashkent); q: number/name/email/subject/message + phone digits. Permission: leads.read.
   */
  list: crud.list,
  /** Status change: `{ status, version }`. Permission: leads.update. */
  setStatus: (actor: Actor, id: string, raw: unknown) => crud.update(actor, id, parseInput(zStatus, raw)),
  /** Internal note: `{ note | null, version }`. Permission: leads.update. */
  setNote: (actor: Actor, id: string, raw: unknown) => crud.update(actor, id, parseInput(zNote, raw)),

  /** Counts by status (badge in the sidebar / dashboard). Permission: leads.read. */
  async counts(actor: Actor): Promise<Record<string, number>> {
    deps.authorize(actor, "leads.read");
    const rows = await deps.db().select({ status: leads.status, n: sql<number>`count(*)::int` }).from(leads).where(isNull(leads.deletedAt)).groupBy(leads.status);
    const out: Record<string, number> = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0]));
    for (const r of rows) out[r.status] = Number(r.n);
    return out;
  },

  /**
   * CSV export (UTF-8 with BOM, `;` separated — opens in Excel). Filters: `{ status?, kind?, from?, to?, q? }`, ≤ 10 000 rows.
   * Returns `{ filename, csv }`. Permission: leads.read. Audited.
   */
  async exportCsv(actor: Actor, raw: { status?: string; kind?: string; from?: string; to?: string; q?: string } = {}): Promise<{ filename: string; csv: string; count: number }> {
    deps.authorize(actor, "leads.read");
    const f = parseInput(
      z.object({
        status: z.string().max(100).optional(),
        kind: z.string().max(60).optional(),
        from: z.string().max(30).optional(),
        to: z.string().max(30).optional(),
        q: z.string().trim().max(100).optional(),
      }),
      raw,
    );
    const conds: SQL[] = [isNull(leads.deletedAt)];
    const statuses = (f.status ?? "").split(",").filter((s): s is Lead["status"] => (LEAD_STATUSES as readonly string[]).includes(s));
    if (statuses.length) conds.push(inArray(leads.status, statuses));
    const kinds = (f.kind ?? "").split(",").filter((s): s is Lead["kind"] => (LEAD_KINDS as readonly string[]).includes(s));
    if (kinds.length) conds.push(inArray(leads.kind, kinds));
    if (f.from) conds.push(gte(leads.createdAt, tashkentDayStart(f.from)));
    if (f.to) conds.push(lt(leads.createdAt, new Date(tashkentDayStart(f.to).getTime() + 86_400_000)));
    if (f.q) {
      const p = `%${escapeLike(f.q)}%`;
      const digits = f.q.replace(/\D/g, "");
      conds.push(
        or(
          ilike(leads.number, p),
          ilike(leads.name, p),
          ilike(leads.phone, p),
          ilike(leads.email, p),
          ilike(leads.subject, p),
          ilike(leads.message, p),
          ...(digits.length >= 3 ? [sql`regexp_replace(coalesce(${leads.phone}, ''), '\\D', '', 'g') like ${`%${digits}%`}`] : []),
        )!,
      );
    }
    const rows = await deps.db().select().from(leads).where(and(...conds)).orderBy(desc(leads.createdAt), asc(leads.id)).limit(10_000);
    // formula injection guard: catch leading whitespace/newlines before =,+,-,@ as well as leading TAB/CR/LF
    const cell = (v: unknown) => {
      let s = v == null ? "" : v instanceof Date ? tashkentTime(v.getTime()) : String(v);
      if (/^[\s\t\r\n]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const head = ["Raqam", "Sana", "Turi", "Holat", "Ism", "Telefon", "Email", "Bosqich", "Mavzu", "Xabar", "Til", "Sahifa", "Izoh", "Telegram"];
    const lines = rows.map((r) =>
      [r.number, r.createdAt, LEAD_KIND_LABEL[r.kind] ?? r.kind, LEAD_STATUS_LABEL[r.status] ?? r.status, r.name, r.phone, r.email, r.level, r.subject, r.message, r.lang, r.sourcePath, r.note, r.telegramSent ? "ha" : "yo'q"]
        .map(cell)
        .join(";"),
    );
    await deps.audit({ actor: actor.userId, action: "leads.export", entity: "leads", entityId: null, after: { rows: rows.length, filter: f }, ip: actor.ip ?? null });
    const stamp = new Date().toISOString().slice(0, 10);
    return { filename: `arizalar-${stamp}.csv`, csv: `\ufeff${[head.map(cell).join(";"), ...lines].join("\r\n")}\r\n`, count: rows.length };
  },

  /** Re-send the Telegram notification for one lead. Returns `{ sent }`. Permission: leads.update. */
  async resendTelegram(actor: Actor, id: string): Promise<{ sent: boolean }> {
    deps.authorize(actor, "leads.update");
    const row = await crud.getRow(actor, id);
    const sent = await notifyLead(row);
    await deps.audit({ actor: actor.userId, action: "leads.telegram", entity: "leads", entityId: id, after: { sent }, ip: actor.ip ?? null });
    return { sent };
  },
};
