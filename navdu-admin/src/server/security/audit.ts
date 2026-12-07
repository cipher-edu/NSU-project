/**
 * Audit jurnali. B3: har bir o'zgartiruvchi amaldan keyin (iloji bo'lsa o'sha tranzaksiya ichida) chaqiring:
 *   await audit({ actor: user, action: "update", entity: "pages", entityId: id, before, after, ip }, tx);
 * before/after dan faqat farq qilgan kalitlar saqlanadi; maxfiy kalitlar (password, token, secret, hash) yashiriladi.
 */
import "server-only";
import { db } from "../../db/client";
import { auditLog } from "../../db/schema/auth";

export type AuditActor = { id: string; login?: string | null } | null;

export type AuditInput = {
  actor: AuditActor;
  /** Masalan: "create" | "update" | "delete" | "publish" | "status" | "auth.login" | "auth.login.failed" ... */
  action: string;
  /** Jadval/resurs nomi: "orders", "pages", "users", "auth" ... */
  entity: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
  /** Login urinishlarida noma'lum foydalanuvchi uchun belgi (masalan kiritilgan login). */
  actorLabel?: string | null;
};

type Inserter = { insert: (typeof db)["insert"] };

const SECRET_KEY = /pass(word)?|secret|token|hash|salt|otp|api[_-]?key/i;
const MAX_JSON = 32 * 1024;

function redact(v: unknown, depth = 0): unknown {
  if (v === null || typeof v !== "object") return v;
  if (v instanceof Date) return v.toISOString();
  if (depth > 6) return "[depth]";
  if (Array.isArray(v)) return v.map((x) => redact(x, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(x, depth + 1);
  return out;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** before/after dan faqat o'zgargan kalitlar (ikkalasi ham obyekt bo'lsa); farq xom qiymatlarda, keyin yashiriladi. */
export function diffForAudit(before: unknown, after: unknown): { before: Record<string, unknown> | null; after: Record<string, unknown> | null } {
  const wrap = (v: unknown): Record<string, unknown> | null => {
    if (v === undefined || v === null) return null;
    const r = redact(v);
    return isPlainObject(r) ? r : { value: r };
  };
  if (!isPlainObject(before) || !isPlainObject(after)) return { before: wrap(before), after: wrap(after) };
  const ob: Record<string, unknown> = {};
  const oa: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (k === "updatedAt" || k === "version") continue;
    if (!same(before[k], after[k])) {
      ob[k] = before[k] ?? null;
      oa[k] = after[k] ?? null;
    }
  }
  return { before: redact(ob) as Record<string, unknown>, after: redact(oa) as Record<string, unknown> };
}

function cap(v: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!v) return v;
  const s = JSON.stringify(v);
  return s.length > MAX_JSON ? { truncated: true, preview: s.slice(0, 2000) } : v;
}

export async function audit(input: AuditInput, executor: Inserter = db): Promise<void> {
  const { before, after } = diffForAudit(input.before, input.after);
  await executor.insert(auditLog).values({
    actorId: input.actor?.id ?? null,
    actorLabel: (input.actor?.login ?? input.actorLabel ?? null)?.slice(0, 100) ?? null,
    action: input.action.slice(0, 80),
    entity: input.entity.slice(0, 80),
    entityId: input.entityId == null ? null : String(input.entityId).slice(0, 100),
    before: cap(before),
    after: cap(after),
    ip: input.ip?.slice(0, 64) ?? null,
    userAgent: input.userAgent?.slice(0, 300) ?? null,
  });
}
