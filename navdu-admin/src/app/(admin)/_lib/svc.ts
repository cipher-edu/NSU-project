/**
 * D1 → B2 xizmatlar adapteri. Admin ekranlari va Server Actions B2 xizmatlarini FAQAT shu fayl orqali chaqiradi —
 * B2 imzolari o'zgarsa, faqat shu yer moslashtiriladi. DB'ga to'g'ridan-to'g'ri murojaat yo'q.
 */
import "server-only";
import { crudRegistry } from "@/server/services/resources";
import { NAV_MAX_DEPTH, navigationTree } from "@/server/services/navigation";
import { uiStringsService } from "@/server/services/ui-strings";
import { settingsService, telegramTest } from "@/server/services/settings";
import { statsService, type DashboardStats as B2Stats } from "@/server/services/stats";
import { pagesService } from "@/server/services/pages";
import { auditLogService, ipBlocksService, loginLimitsService, securityIncidentsService, usersService, usersWriteService } from "@/server/services/system";
import { trashService, TRASH_TYPES as B2_TRASH_TYPES } from "@/server/services/trash";
import type { Actor } from "@/server/services/types";
import type { I18n } from "@/components/admin/types";

/* ---------------- Turlar (UI tomondagi shakl) ---------------- */

export type NavNode = {
  id: string;
  key: string;
  label: I18n;
  href: string | null;
  external: boolean;
  description: I18n | null;
  photo: string | null;
  sortOrder: number;
  isActive: boolean;
  version: number;
  children: NavNode[];
};
export type NavTree = { stamp: string; items: NavNode[] };
export type NavTreeInput = {
  id?: string;
  key?: string;
  label: I18n;
  description: I18n | null;
  href: string | null;
  external: boolean;
  photo: string | null;
  isActive: boolean;
  children: NavTreeInput[];
};

export type UiStringRow = { key: string; value: I18n; group: string; version: number; updatedAt?: string | Date | null };

export type SettingRow<T = unknown> = { key: string; value: T; version: number };

export type DashboardStats = B2Stats;

/* ---------------- Generic CRUD ---------------- */

export type ListQ = { page: number; size: number; sort: { field: string; dir: "asc" | "desc" }[]; q?: string; filter: Record<string, string> };
export type ListR<T = Record<string, unknown>> = { data: T[]; meta: { page: number; size: number; total: number } };

type CrudLike = {
  list: (a: Actor, q: ListQ) => Promise<ListR<unknown>>;
  get: (a: Actor, id: string) => Promise<unknown>;
  create: (a: Actor, v: unknown) => Promise<unknown>;
  update: (a: Actor, id: string, v: unknown) => Promise<unknown>;
  remove: (a: Actor, id: string) => Promise<unknown>;
  restore: (a: Actor, id: string) => Promise<unknown>;
};

const registry = crudRegistry as unknown as Record<string, CrudLike>;

export function crud(resource: string): CrudLike {
  const s = Object.hasOwn(registry, resource) ? registry[resource] : undefined;
  if (!s) throw new Error(`Noma'lum resurs: ${resource}`);
  return s;
}

/** Barcha yozuvlar (sahifalab). */
export async function listAll<T>(actor: Actor, resource: string, filter: Record<string, string> = {}, sort: ListQ["sort"] = [], max = 5000): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; out.length < max; page++) {
    const r = await crud(resource).list(actor, { page, size: 100, sort, filter });
    out.push(...(r.data as T[]));
    if (r.data.length < 100 || out.length >= r.meta.total) break;
  }
  return out;
}

/* ---------------- Navigatsiya ---------------- */

export const navigation = {
  /** Xizmat qabul qiladigan maksimal chuqurlik (UI shu bilan cheklaydi). */
  maxDepth: NAV_MAX_DEPTH as number,
  tree: async (actor: Actor): Promise<NavTree> => {
    const r = await navigationTree.getTree(actor);
    return { stamp: r.stamp, items: r.items as NavNode[] };
  },
  /** Butun daraxt; `stamp` eskirgan bo'lsa — 409. Yangi daraxtni qaytaradi. */
  save: async (actor: Actor, items: NavTreeInput[], stamp: string | null): Promise<NavTree> => {
    const r = await navigationTree.saveTree(actor, { items, ...(stamp ? { stamp } : {}) });
    return { stamp: r.stamp, items: r.items as NavNode[] };
  },
};

/* ---------------- Interfeys matnlari ---------------- */

export const uiStrings = {
  /** Hammasi (yoki guruh) — sahifalab yig'iladi. */
  list: async (actor: Actor, f: { group?: string; q?: string } = {}): Promise<UiStringRow[]> => {
    const out: UiStringRow[] = [];
    for (let page = 1; page < 50; page++) {
      const r = await uiStringsService.list(actor, { ...f, page, size: 500 });
      out.push(...(r.data as UiStringRow[]));
      if (r.data.length < 500 || out.length >= r.meta.total) break;
    }
    return out;
  },
  update: (actor: Actor, item: { key: string; value: I18n; version: number }): Promise<UiStringRow> => uiStringsService.update(actor, item) as Promise<UiStringRow>,
  get: (actor: Actor, key: string): Promise<UiStringRow> => uiStringsService.get(actor, key) as Promise<UiStringRow>,
};

/* ---------------- Sozlamalar ---------------- */

export const settings = {
  /** Saqlanmagan kalit — standart qiymat, version 0. `telegram.notify.botToken` maskalangan. */
  get: async <T,>(actor: Actor, key: string): Promise<SettingRow<T>> => (await settingsService.get(actor, key)) as unknown as SettingRow<T>,
  set: async (actor: Actor, key: string, value: unknown, version: number | null): Promise<SettingRow> => (await settingsService.set(actor, key, { value, version: version ?? 0 })) as unknown as SettingRow,
};

/* ---------------- Statistika, Telegram ---------------- */

export const stats = { dashboard: (actor: Actor): Promise<DashboardStats> => statsService.dashboard(actor) };

export const telegram = {
  test: async (actor: Actor): Promise<{ sent: boolean; botConfigured: boolean; error?: string }> => {
    const r = await telegramTest(actor);
    return { sent: r.sent, botConfigured: r.configured };
  },
};

/* ---------------- Foydalanuvchilar, audit, xavfsizlik, savat ---------------- */

export const users = { read: usersService, write: usersWriteService };
export const audit = auditLogService;
export const security = { incidents: securityIncidentsService, ipBlocks: ipBlocksService, loginLimits: loginLimitsService };
export const trash = trashService;
export const TRASH_TYPES = B2_TRASH_TYPES;

/* ---------------- Sahifalar (tanlov ro'yxatlari uchun; D2 resursi) ---------------- */

/** Sahifa tanlovi: `{ value: path, label: "path — sarlavha" }`. Xato bo'lsa bo'sh ro'yxat. */
export async function pageOptions(actor: Actor): Promise<{ value: string; label: string }[]> {
  try {
    const out: { path: string; title: string }[] = [];
    for (let page = 1; page < 20; page++) {
      const r = await pagesService.list(actor, { page, size: 100, sort: [{ field: "path", dir: "asc" }], filter: {} } as never);
      out.push(...r.data);
      if (r.data.length < 100 || out.length >= r.meta.total) break;
    }
    return out.map((p) => ({ value: p.path, label: p.title ? `${p.path} — ${p.title}` : p.path })).sort((a, b) => a.value.localeCompare(b.value));
  } catch {
    return [];
  }
}
