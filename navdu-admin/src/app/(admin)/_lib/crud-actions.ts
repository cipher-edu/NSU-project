"use server";
/**
 * Umumiy CRUD Server Actions — B2 `crudRegistry` xizmatlari orqali (ruxsat, audit — xizmatda).
 * `resource` — registry kaliti (whitelist), qiymatlar xizmat zod sxemasida tekshiriladi.
 */
import { revalidatePath } from "next/cache";
import { ValidationError } from "@/server/http/errors";
import type { ActionResult, ListQuery } from "@/components/admin/types";
import { run, toServiceQuery } from "./action";
import { crud } from "./svc";

/** Admin ekranlari ishlatadigan resurslar (whitelist). */
const RESOURCES = new Set(["news", "programs", "leads", "navigation", "media", "users"]);

function svc(resource: string) {
  if (typeof resource !== "string" || !RESOURCES.has(resource)) throw new ValidationError("Noma'lum resurs");
  return crud(resource) as ReturnType<typeof crud> & { reorder?: (a: unknown, ids: string[]) => Promise<unknown> };
}

const MAX_BULK = 200;
const ids = (v: unknown): string[] => {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_BULK || v.some((x) => typeof x !== "string")) throw new ValidationError("Tanlov noto'g'ri");
  return v as string[];
};

/** Yaratish (id=null) yoki yangilash (values.version majburiy). */
export async function saveRecord(resource: string, id: string | null, values: Record<string, unknown>, path?: string): Promise<ActionResult> {
  const r = await run(async (actor) => {
    const s = svc(resource);
    return id ? s.update(actor, id, values) : s.create(actor, values);
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}

export async function deleteRecords(resource: string, list: string[], path?: string): Promise<ActionResult<{ count: number }>> {
  const r = await run(async (actor) => {
    const s = svc(resource);
    let count = 0;
    for (const id of ids(list)) {
      await s.remove(actor, id);
      count++;
    }
    return { count };
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}

export async function restoreRecord(resource: string, id: string, path?: string): Promise<ActionResult> {
  const r = await run((actor) => svc(resource).restore(actor, id));
  if (r.ok && path) revalidatePath(path);
  return r;
}

/** Bir nechta yozuvga bir xil o'zgarish (masalan isActive). Har biri o'z versiyasi bilan. */
export async function bulkPatch(resource: string, items: { id: string; version: number }[], patch: Record<string, unknown>, path?: string): Promise<ActionResult<{ count: number }>> {
  const r = await run(async (actor) => {
    const s = svc(resource);
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_BULK) throw new ValidationError("Tanlov noto'g'ri");
    let count = 0;
    for (const it of items) {
      await s.update(actor, String(it.id), { ...patch, version: it.version });
      count++;
    }
    return { count };
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}

export async function reorderRecords(resource: string, list: string[], path?: string): Promise<ActionResult> {
  const r = await run(async (actor) => {
    const s = svc(resource);
    if (!s.reorder) throw new ValidationError("Bu resursni tartiblab bo'lmaydi");
    await s.reorder(actor, ids(list));
    return null;
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}

/** Klient tomondagi qidiruv/tanlov ro'yxatlari uchun (masalan kategoriya tanlagich). */
export async function listRecords(resource: string, q: ListQuery): Promise<ActionResult<{ data: unknown[]; meta: { page: number; size: number; total: number } }>> {
  return run((actor) => svc(resource).list(actor, toServiceQuery({ ...q, size: Math.min(q.size, 100) })));
}
