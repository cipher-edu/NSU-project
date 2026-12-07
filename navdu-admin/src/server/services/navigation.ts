/**
 * Menyu (navigation): CRUD + butun daraxtni o'qish/saqlash. Ruxsatlar: navigation.read, yozish — navigation.update.
 * Daraxt ko'pi bilan NAV_MAX_DEPTH (4) daraja. Har o'zgarishdan keyin audit + revalidateSite().
 */
import { and, asc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { z } from "zod";
import { navigation, type I18n, type Lang, type NavItem } from "../../db/schema";
import { ConflictError, ValidationError } from "../http/errors";
import { parseInput, UUID_RE } from "../http/validation";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { i18n, i18nOpt, zHref, zId, zPath, zSort, zText } from "./schemas";
import type { Actor, Db } from "./types";

const deps = defaultDeps;
/** Seed menu (nsuz.uz) has 4 levels (Universitet > Rahbariyat > Boshqaruv organlari > ...), so 4 is allowed. */
export const NAV_MAX_DEPTH = 4;

const navBase = z.object({
  menu: z.literal("main").optional(),
  key: zText(200).optional(),
  parentId: zId.nullable().optional(),
  label: i18n(200),
  /** null/"" — section header without a link */
  href: zHref.nullable().optional(),
  external: z.boolean().optional(),
  description: i18nOpt(1000).optional(),
  photo: zPath.nullable().optional(),
  sortOrder: zSort.optional(),
  isActive: z.boolean().optional(),
});

async function depthOf(tx: Db, id: string | null | undefined, rejectId?: string): Promise<number> {
  let d = 0;
  const seen = new Set<string>();
  for (let cur = id ?? null; cur && d < 10; d++) {
    if (cur === rejectId) throw new ValidationError("Ichki bandga ko'chirib bo'lmaydi (sikl)", { parentId: "Sikl" });
    if (seen.has(cur)) throw new ValidationError("Menyu daraxtida sikl aniqlandi", { parentId: "Sikl" });
    seen.add(cur);
    const [r] = await tx.select({ parentId: navigation.parentId }).from(navigation).where(and(eq(navigation.id, cur), isNull(navigation.deletedAt))).limit(1);
    if (!r) throw new ValidationError("Ota band topilmadi", { parentId: "Topilmadi" });
    cur = r.parentId;
  }
  return d;
}

/** Subtree height starting at `id` (1 = leaf, 2 = has children, ...). */
async function subtreeHeight(tx: Db, id: string): Promise<number> {
  const rows = await tx.select({ id: navigation.id, parentId: navigation.parentId }).from(navigation).where(and(eq(navigation.menu, "main"), isNull(navigation.deletedAt)));
  const kids = new Map<string, string[]>();
  for (const r of rows) {
    if (r.parentId) (kids.get(r.parentId) ?? kids.set(r.parentId, []).get(r.parentId)!).push(r.id);
  }
  const walk = (nid: string, seen: Set<string>): number => {
    if (seen.has(nid)) return 0;
    seen.add(nid);
    const ch = kids.get(nid) ?? [];
    if (!ch.length) return 1;
    let best = 0;
    for (const c of ch) best = Math.max(best, walk(c, seen));
    return 1 + best;
  };
  return walk(id, new Set());
}

async function descendantIds(tx: Db, rootId: string): Promise<string[]> {
  const rows = await tx.select({ id: navigation.id, parentId: navigation.parentId }).from(navigation).where(and(eq(navigation.menu, "main"), isNull(navigation.deletedAt)));
  const kids = new Map<string, string[]>();
  for (const r of rows) {
    if (r.parentId) (kids.get(r.parentId) ?? kids.set(r.parentId, []).get(r.parentId)!).push(r.id);
  }
  const out: string[] = [];
  const stack = [...(kids.get(rootId) ?? [])];
  const seen = new Set<string>([rootId]);
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    for (const c of kids.get(id) ?? []) stack.push(c);
  }
  return out;
}

/** Plain CRUD (registry `/api/v1/admin/navigation`). Prefer `getTree`/`saveTree` in the UI. */
export const navigationService = createCrudService({
  table: navigation,
  entity: "navigation",
  resource: "navigation",
  permissionFor: (a) => (a === "read" ? "navigation.read" : "navigation.update"),
  createSchema: navBase,
  updateSchema: navBase.partial(),
  sortable: { sortOrder: navigation.sortOrder, createdAt: navigation.createdAt, updatedAt: navigation.updatedAt, href: navigation.href },
  defaultSort: "sortOrder",
  filterable: { menu: navigation.menu, parentId: navigation.parentId, isActive: navigation.isActive },
  searchable: [navigation.label, navigation.href],
  prepareCreate: async (input, { tx }) => {
    if (input.parentId && (await depthOf(tx, input.parentId)) >= NAV_MAX_DEPTH) throw new ValidationError(`Ko'pi bilan ${NAV_MAX_DEPTH} daraja`, { parentId: "Juda chuqur" });
    return { ...input, menu: "main" as const, href: input.href || null, key: input.key || `n-${crypto.randomUUID().slice(0, 8)}` };
  },
  prepareUpdate: async (input, ex, { tx }) => {
    if (input.parentId !== undefined && input.parentId !== ex.parentId && input.parentId) {
      if (input.parentId === ex.id) throw new ValidationError("O'ziga ota bo'la olmaydi", { parentId: "Noto'g'ri" });
      const parentDepth = await depthOf(tx, input.parentId, ex.id);
      const height = await subtreeHeight(tx, ex.id);
      if (parentDepth + height > NAV_MAX_DEPTH) throw new ValidationError(`Ko'pi bilan ${NAV_MAX_DEPTH} daraja`, { parentId: "Juda chuqur" });
    }
    const rest = { ...input };
    delete rest.menu;
    return { ...rest, ...(input.href !== undefined ? { href: input.href || null } : {}) };
  },
  afterWrite: async (op, row, _prev, { tx }) => {
    if (op === "delete") {
      const desc = await descendantIds(tx, row.id);
      if (desc.length) {
        await tx
          .update(navigation)
          .set({ deletedAt: new Date(), updatedAt: new Date(), version: sql`${navigation.version} + 1` })
          .where(and(inArray(navigation.id, desc), isNull(navigation.deletedAt)));
      }
    }
  },
  deps,
});

/* ───────── tree ───────── */

export type NavTreeNode = {
  id: string;
  key: string;
  label: I18n;
  href: string | null;
  external: boolean;
  description: I18n | null;
  photo: string | null;
  isActive: boolean;
  sortOrder: number;
  version: number;
  children: NavTreeNode[];
};

/** Rows → nested tree (sortOrder, then createdAt). Orphans (deleted parent) are dropped. */
export function buildTree(rows: NavItem[]): NavTreeNode[] {
  const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime());
  const byParent = new Map<string | null, NavItem[]>();
  for (const r of sorted) (byParent.get(r.parentId) ?? byParent.set(r.parentId, []).get(r.parentId)!).push(r);
  const walk = (pid: string | null, depth: number): NavTreeNode[] =>
    depth > NAV_MAX_DEPTH + 2
      ? []
      : (byParent.get(pid) ?? []).map((r) => ({
          id: r.id,
          key: r.key,
          label: r.label,
          href: r.href,
          external: r.external,
          description: r.description,
          photo: r.photo,
          isActive: r.isActive,
          sortOrder: r.sortOrder,
          version: r.version,
          children: walk(r.id, depth + 1),
        }));
  return walk(null, 1);
}

async function liveRows(db: Db): Promise<NavItem[]> {
  return db.select().from(navigation).where(and(eq(navigation.menu, "main"), isNull(navigation.deletedAt))).orderBy(asc(navigation.sortOrder));
}

async function stampOf(db: Db): Promise<string> {
  const [r] = await db.select({ m: max(navigation.updatedAt), n: sql<number>`count(*)::int` }).from(navigation).where(eq(navigation.menu, "main"));
  return `${r?.m ? new Date(r.m).toISOString() : "0"}:${r?.n ?? 0}`;
}

type InNode = {
  id?: string;
  key?: string;
  label: I18n;
  href?: string | null;
  external?: boolean;
  description?: I18n | null;
  photo?: string | null;
  isActive?: boolean;
  children?: InNode[];
};

const zNode: z.ZodType<InNode> = z.lazy(() =>
  z.object({
    id: z.string().regex(UUID_RE, "Identifikator noto'g'ri").optional(),
    key: zText(200).optional(),
    label: i18n(200),
    href: zHref.nullable().optional(),
    external: z.boolean().optional(),
    description: i18nOpt(1000).optional(),
    photo: zPath.nullable().optional(),
    isActive: z.boolean().optional(),
    children: z.array(zNode).max(200).optional(),
  }),
) as z.ZodType<InNode>;

const zSaveTree = z.object({
  /** `stamp` from getTree (optimistic lock for the whole tree); omit to force. */
  stamp: z.string().max(100).optional(),
  items: z.array(zNode).max(200),
});

export const navigationTree = {
  /**
   * Whole main menu as a nested tree (all items, including inactive) + `stamp` for saveTree's optimistic lock.
   * Returns `{ menu: "main", stamp, items: NavTreeNode[] }`. Permission: navigation.read.
   */
  async getTree(actor: Actor) {
    deps.authorize(actor, "navigation.read");
    const db = deps.db();
    const [rows, stamp] = await Promise.all([liveRows(db), stampOf(db)]);
    return { menu: "main" as const, stamp, items: buildTree(rows) };
  },

  /**
   * Saves the whole tree in ONE transaction: input `{ stamp?, items: InNode[] }` (nested `children`, ≤ NAV_MAX_DEPTH levels, ≤ 1000 nodes).
   * Nodes with `id` are updated (label/href/external/description/photo/isActive + parentId/sortOrder from position),
   * nodes without `id` are created, existing nodes missing from the input are soft-deleted (savat).
   * 409 when `stamp` is stale. Returns the new tree (same shape as getTree). Permission: navigation.update.
   */
  async saveTree(actor: Actor, raw: unknown) {
    deps.authorize(actor, "navigation.update");
    const input = parseInput(zSaveTree, raw);
    const flat: { node: InNode; parentRef: number | null; sortOrder: number; depth: number }[] = [];
    const visit = (nodes: InNode[], parentRef: number | null, depth: number, path: string) => {
      if (depth > NAV_MAX_DEPTH && nodes.length) throw new ValidationError(`Menyu ko'pi bilan ${NAV_MAX_DEPTH} daraja`, { [path]: "Juda chuqur" });
      nodes.forEach((n, i) => {
        flat.push({ node: n, parentRef, sortOrder: i, depth });
        const idx = flat.length - 1;
        visit(n.children ?? [], idx, depth + 1, `${path}.${i}.children`);
      });
    };
    visit(input.items, null, 1, "items");
    if (flat.length > 1000) throw new ValidationError("Juda ko'p band", { items: "Ko'pi bilan 1000 ta" });
    const ids = flat.map((f) => f.node.id).filter(Boolean) as string[];
    if (new Set(ids).size !== ids.length) throw new ValidationError("Takrorlangan band", { items: "Bitta band ikki marta uchradi" });

    const counts = { created: 0, updated: 0, deleted: 0 };
    await deps.db().transaction(async (txx) => {
      const tx = txx as Db;
      // serialize concurrent tree saves
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('navigation:main'))`);
      if (input.stamp && input.stamp !== (await stampOf(tx))) throw new ConflictError("Menyu boshqa foydalanuvchi tomonidan o'zgartirilgan — sahifani yangilang");
      const existing = new Map((await liveRows(tx)).map((r) => [r.id, r]));
      for (const id of ids) if (!existing.has(id)) throw new ValidationError("Band topilmadi", { items: `Topilmadi: ${id}` });
      const realIds: string[] = [];
      const now = new Date();
      for (const f of flat) {
        const n = f.node;
        const parentId = f.parentRef === null ? null : realIds[f.parentRef];
        const values = {
          label: n.label,
          href: n.href || null,
          external: n.external ?? false,
          description: n.description ?? null,
          photo: n.photo ?? null,
          isActive: n.isActive ?? true,
          parentId,
          sortOrder: f.sortOrder,
        };
        if (n.id) {
          const ex = existing.get(n.id)!;
          const changed = (Object.keys(values) as (keyof typeof values)[]).some((k) => JSON.stringify(ex[k]) !== JSON.stringify(values[k]));
          if (changed) {
            await tx.update(navigation).set({ ...values, updatedAt: now, version: sql`${navigation.version} + 1` }).where(eq(navigation.id, n.id));
            counts.updated++;
          }
          realIds.push(n.id);
        } else {
          const [r] = await tx
            .insert(navigation)
            .values({ ...values, menu: "main", key: n.key || `n-${crypto.randomUUID().slice(0, 8)}` })
            .returning({ id: navigation.id });
          realIds.push(r.id);
          counts.created++;
        }
      }
      const keep = new Set(realIds);
      for (const id of existing.keys()) {
        if (keep.has(id)) continue;
        await tx.update(navigation).set({ deletedAt: now, updatedAt: now, version: sql`${navigation.version} + 1` }).where(eq(navigation.id, id));
        counts.deleted++;
      }
      await deps.audit({ actor: actor.userId, action: "navigation.save_tree", entity: "navigation", entityId: null, after: { ...counts, total: flat.length }, ip: actor.ip ?? null }, tx);
    });
    deps.revalidate?.("navigation");
    return { ...(await navigationTree.getTree(actor)), ...counts };
  },
};

/* ───────── public ───────── */

/** Site `MenuItem` (navdu-web src/lib/site.ts). */
export type MenuItem = { label: string; href: string | null; external: boolean; desc?: string; children: MenuItem[] };

const pick = (v: I18n | null | undefined, lang: Lang) => (v ? (v[lang]?.trim() ? v[lang] : v.uz) : "");

/** Active items only (inactive parent hides its subtree), sorted by sortOrder, labels resolved to `lang` (fallback uz). */
export async function publicMenu(lang: Lang, db: Db = deps.db()): Promise<MenuItem[]> {
  const rows = (await liveRows(db)).filter((r) => r.isActive);
  const toItem = (n: NavTreeNode): MenuItem => {
    const item: MenuItem = { label: pick(n.label, lang), href: n.href, external: n.external, children: n.children.filter((c) => c.isActive).map(toItem) };
    if (n.description) item.desc = pick(n.description, lang);
    return item;
  };
  return buildTree(rows).map(toItem);
}
