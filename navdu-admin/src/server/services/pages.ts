/**
 * Sahifalar (pages + page_versions). Draft / published model:
 *  - `draft` — tahrirdagi nusxa (Record<Lang, PageContent>), `update` faqat draft'ni saqlaydi (saytga ta'sir qilmaydi);
 *  - `publish` — draft → published nusxasi, status "published", page_versions yozuvi;
 *  - `unpublish` — status "draft" (published nusxasi saqlanadi, lekin saytda ko'rinmaydi); `archive` — status "archived";
 *  - `restoreVersion` — versiya mazmuni draft'ga ko'chiriladi (keyin e'lon qilish kerak).
 * Ruxsatlar: pages.read/create/update/delete, nashr amallari — pages.publish. Hammasi audit + revalidateSite().
 */
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { pages, pageVersions, type Page, type PageContentI18n, type PageStatus } from "../../db/schema";
import { ConflictError, NotFoundError, ValidationError } from "../http/errors";
import { escapeLike, type ListQuery } from "../http/query";
import { parseInput, UUID_RE } from "../http/validation";
import { emptyPageContent, zPageContentI18n } from "./content-schemas";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { zSort, zText } from "./schemas";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

/* ───────── path validation ───────── */

/** DB constraint: `^/[a-z0-9/_-]*$`. */
export const PAGE_PATH_RE = /^\/[a-z0-9/_-]*$/;

/**
 * Rules for NEW paths (create / path change / duplicate):
 *  - "/" or `/pages/<seg>[/<seg>…]` or `/faculties/<seg>[/…]` (the site only localizes links under these prefixes);
 *  - segments `[a-z0-9][a-z0-9_-]*`, no empty segments / trailing slash, ≤ 200 chars, ≤ 6 segments;
 *  - `/pages/education/<bachelor|master>/<slug>` is reserved for program pages.
 */
export function pagePathError(path: string): string | null {
  if (path === "/") return null;
  if (path.length > 200) return "Yo'l juda uzun (≤ 200)";
  if (!PAGE_PATH_RE.test(path)) return "Faqat kichik lotin harflari, raqam, '-', '_' va '/'";
  const segs = path.split("/").slice(1);
  if (segs.some((s) => !/^[a-z0-9][a-z0-9_-]*$/.test(s))) return "Bo'sh yoki noto'g'ri bo'lak (masalan '//' yoki oxirida '/')";
  if (segs[0] !== "pages" && segs[0] !== "faculties") return "Yo'l /pages/... yoki /faculties/... bilan boshlanishi kerak";
  if (segs.length < 2) return "Bo'lim nomini kiriting (masalan /pages/about)";
  if (segs.length > 6) return "Ko'pi bilan 6 daraja";
  if (segs[0] === "pages" && segs[1] === "education" && (segs[2] === "bachelor" || segs[2] === "master") && segs.length > 3) return "Bu yo'l ta'lim dasturlari uchun band";
  return null;
}

const zPath = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((v, ctx) => {
    const e = pagePathError(v);
    if (e) ctx.addIssue({ code: "custom", message: e });
  });

/* ───────── DTOs ───────── */

/** List row (no content): title = draft.uz.title. */
export type PageListItem = {
  id: string;
  path: string;
  status: PageStatus;
  title: string;
  sortOrder: number;
  publishedAt: Date | null;
  updatedAt: Date;
  createdAt: Date;
  deletedAt: Date | null;
  version: number;
  /** draft differs from published (or never published) */
  hasUnpublishedChanges: boolean;
};

const sameContent = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function toListItem(p: Page): PageListItem {
  return {
    id: p.id,
    path: p.path,
    status: p.status,
    title: p.draft?.uz?.title ?? "",
    sortOrder: p.sortOrder,
    publishedAt: p.publishedAt,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
    deletedAt: p.deletedAt,
    version: p.version,
    hasUnpublishedChanges: !p.published || !sameContent(p.draft, p.published),
  };
}

/** Full page + flag. */
export type PageDTO = Page & { hasUnpublishedChanges: boolean };
const withFlags = (p: Page): PageDTO => ({ ...p, hasUnpublishedChanges: !p.published || !sameContent(p.draft, p.published) });

/* ───────── base CRUD (list/get/update draft/delete/restore) ───────── */

const zCreate = z.object({
  path: zPath,
  /** full draft; omit → empty page with `title` in uz */
  draft: zPageContentI18n.optional(),
  title: zText(500).optional(),
  sortOrder: zSort.optional(),
});
const zUpdate = z.object({
  path: zPath.optional(),
  draft: zPageContentI18n.optional(),
  sortOrder: zSort.optional(),
});

const base = createCrudService({
  table: pages,
  entity: "pages",
  resource: "pages",
  createSchema: zCreate,
  updateSchema: zUpdate,
  sortable: { path: pages.path, sortOrder: pages.sortOrder, updatedAt: pages.updatedAt, createdAt: pages.createdAt, publishedAt: pages.publishedAt, status: pages.status },
  defaultSort: "path",
  filterable: { status: pages.status },
  customFilters: {
    /** `filter[prefix]=/faculties` → path = prefix OR path LIKE prefix/% */
    prefix: (raw) => {
      const p = raw.replace(/\/+$/, "") || "/";
      return p === "/" ? sql`true` : sql`(${pages.path} = ${p} or ${pages.path} like ${`${escapeLike(p)}/%`})`;
    },
  },
  searchable: [pages.path],
  prepareCreate: (input, { actor }) => {
    const draft: PageContentI18n = input.draft ?? { uz: { ...emptyPageContent(), title: input.title ?? "" }, ru: emptyPageContent(), en: emptyPageContent() };
    return { path: input.path, draft, status: "draft" as const, published: null, sortOrder: input.sortOrder ?? 0, updatedBy: actor.userId };
  },
  prepareUpdate: (input, _ex, { actor }) => ({ ...input, updatedBy: actor.userId }),
  deps,
});

/** Title search (draft uz/ru/en) in addition to path. */
function titleSearch(q: string | undefined) {
  if (!q) return undefined;
  const p = `%${escapeLike(q)}%`;
  return sql`(${pages.path} ilike ${p} or concat_ws(' ', ${pages.draft}->'uz'->>'title', ${pages.draft}->'ru'->>'title', ${pages.draft}->'en'->>'title') ilike ${p})`;
}

async function assertPathFree(db: Db, path: string, exceptId?: string) {
  const conds = [eq(pages.path, path), isNull(pages.deletedAt)];
  if (exceptId) conds.push(ne(pages.id, exceptId));
  const [dup] = await db.select({ id: pages.id }).from(pages).where(and(...conds)).limit(1);
  if (dup) throw new ValidationError("Bu yo'l band", { path: "Bunday yo'lli sahifa mavjud" });
}

async function nextVersionNo(tx: Db, pageId: string): Promise<number> {
  const [r] = await tx.select({ n: sql<number>`coalesce(max(${pageVersions.version}), 0)::int` }).from(pageVersions).where(eq(pageVersions.pageId, pageId));
  return Number(r?.n ?? 0) + 1;
}

/** Locked state change (publish/unpublish/archive/restoreVersion) in one transaction. */
async function transition(
  actor: Actor,
  id: string,
  expectedVersion: number,
  action: string,
  perm: string,
  mutate: (p: Page, tx: Db) => Promise<Partial<typeof pages.$inferInsert>>,
): Promise<PageDTO> {
  deps.authorize(actor, perm);
  if (!UUID_RE.test(id)) throw new NotFoundError();
  const row = await deps.db().transaction(async (txx) => {
    const tx = txx as Db;
    const [p] = await tx.select().from(pages).where(and(eq(pages.id, id), isNull(pages.deletedAt))).limit(1);
    if (!p) throw new NotFoundError();
    if (p.version !== expectedVersion) throw new ConflictError(undefined, { currentVersion: p.version });
    const patch = await mutate(p, tx);
    const [r] = await tx
      .update(pages)
      .set({ ...patch, updatedBy: actor.userId, updatedAt: new Date(), version: sql`${pages.version} + 1` })
      .where(and(eq(pages.id, id), eq(pages.version, expectedVersion)))
      .returning();
    if (!r) throw new ConflictError(undefined, { currentVersion: p.version });
    await deps.audit(
      { actor: actor.userId, action: `pages.${action}`, entity: "pages", entityId: id, before: { status: p.status, path: p.path }, after: { status: r.status, path: r.path, ...(patch.publishedAt ? { publishedAt: r.publishedAt } : {}) }, ip: actor.ip ?? null },
      tx,
    );
    return r;
  });
  deps.revalidate?.("pages");
  return withFlags(row);
}

const zLock = z.object({ version: z.coerce.number().int().min(0), note: zText(500).optional() });

export const pagesService = {
  entity: base.entity,
  resource: base.resource,
  sortable: base.sortable,
  filterable: base.filterable,
  defaultSort: base.defaultSort,
  hasSoftDelete: true,

  /**
   * List (no content). Query: `page,size,sort,q` (path + draft titles), `filter[status]=draft|published|archived`,
   * `filter[prefix]=/faculties`, `deleted=only|with`. Permission: pages.read.
   */
  async list(actor: Actor, q: ListQuery): Promise<{ data: PageListItem[]; meta: { page: number; size: number; total: number } }> {
    const r = await base.list(actor, { ...q, q: undefined }, titleSearch(q.q));
    return { ...r, data: (r.data as Page[]).map(toListItem) };
  },

  /**
   * Full row + `hasUnpublishedChanges`: `{ id, path, status, draft, published, sortOrder, publishedAt, updatedBy, updatedAt, version, … }`.
   * Permission: pages.read.
   */
  async get(actor: Actor, id: string, opts: { withDeleted?: boolean } = {}): Promise<PageDTO> {
    return withFlags((await base.get(actor, id, opts)) as Page);
  },

  /** Page by path (admin; any status). Permission: pages.read. */
  async getByPath(actor: Actor, path: string): Promise<Page> {
    deps.authorize(actor, "pages.read");
    const [p] = await deps.db().select().from(pages).where(and(eq(pages.path, path), isNull(pages.deletedAt))).limit(1);
    if (!p) throw new NotFoundError();
    return p;
  },

  /**
   * New page (status draft, nothing published). Input: `{ path, title?, draft?, copyFromId?, sortOrder? }`.
   * `copyFromId` → that page's draft is copied (uz title replaced by `title` when given). Otherwise empty content.
   * Path rules: see `pagePathError` (taken path → 400 `fields.path`). Permission: pages.create.
   */
  async create(actor: Actor, raw: unknown): Promise<PageDTO> {
    deps.authorize(actor, "pages.create");
    const obj = { ...((raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>) };
    const copyFromId = obj.copyFromId;
    delete obj.copyFromId;
    delete obj.blocks; // legacy karvon field
    if (typeof copyFromId === "string" && copyFromId) {
      const src = await base.getRow(actor, copyFromId);
      const draft = structuredClone(src.draft);
      if (typeof obj.title === "string" && obj.title.trim()) draft.uz = { ...draft.uz, title: obj.title.trim() };
      obj.draft = draft;
    }
    const input = parseInput(zCreate, obj);
    await assertPathFree(deps.db(), input.path);
    return withFlags((await base.create(actor, input)) as Page);
  },

  /**
   * Saves the draft and/or path/sortOrder. Input: `{ version, draft?, path?, sortOrder? }` (optimistic lock → 409).
   * HTML in draft is sanitized. Does NOT change the published snapshot. Permission: pages.update.
   */
  async update(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    deps.authorize(actor, "pages.update");
    const obj = { ...((raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>) };
    if (typeof obj.path === "string") {
      const cur = await base.getRow(actor, id);
      const next = obj.path.trim().toLowerCase();
      if (next !== cur.path) {
        if (cur.path === "/") throw new ValidationError("Bosh sahifa yo'lini o'zgartirib bo'lmaydi", { path: "Ruxsat yo'q" });
        await assertPathFree(deps.db(), next, id);
      } else delete obj.path; // unchanged legacy paths skip the new-path rules
    }
    return withFlags((await base.update(actor, id, obj)) as Page);
  },

  /** Alias of `update` for the editor: `{ draft, version }` → page. Permission: pages.update. */
  saveDraft(actor: Actor, id: string, raw: { draft: unknown; version: number | string }): Promise<PageDTO> {
    return pagesService.update(actor, id, { draft: raw?.draft, version: raw?.version });
  },

  /** Soft delete (savat). The home page "/" cannot be deleted. Permission: pages.delete. */
  async remove(actor: Actor, id: string, version?: number): Promise<Page> {
    const cur = await base.getRow(actor, id);
    if (cur.path === "/") throw new ValidationError("Bosh sahifani o'chirib bo'lmaydi", { id: "Ruxsat yo'q" });
    return base.remove(actor, id, version) as Promise<Page>;
  },

  /** Restore from savat (409 if another live page took the path). Permission: pages.delete. */
  async restore(actor: Actor, id: string): Promise<Page> {
    const cur = await base.getRow(actor, id, { withDeleted: true });
    await assertPathFree(deps.db(), cur.path, id).catch(() => {
      throw new ConflictError("Bu yo'lda boshqa sahifa bor — avval uning yo'lini o'zgartiring");
    });
    return base.restore(actor, id) as Promise<Page>;
  },

  /**
   * Publish: published = draft, status "published", publishedAt = now, new page_versions row (status published, note).
   * Input: `{ version, note? }`. Permission: pages.publish.
   */
  async publish(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    const { version, note } = parseInput(zLock, raw);
    return transition(actor, id, version, "publish", "pages.publish", async (p, tx) => {
      await tx.insert(pageVersions).values({ pageId: p.id, version: await nextVersionNo(tx, p.id), content: p.draft, status: "published", note: note || null, createdBy: actor.userId });
      return { published: p.draft, status: "published", publishedAt: new Date() };
    });
  },

  /** Hide from the site (status "draft"; published snapshot kept for history). Input: `{ version }`. Permission: pages.publish. */
  async unpublish(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    const { version } = parseInput(zLock, raw);
    return transition(actor, id, version, "unpublish", "pages.publish", async (p) => {
      if (p.path === "/") throw new ValidationError("Bosh sahifani yashirib bo'lmaydi", { id: "Ruxsat yo'q" });
      return { status: "draft" };
    });
  },

  /** Archive (hidden from the site, kept in the list with status "archived"). Input: `{ version }`. Permission: pages.publish. */
  async archive(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    const { version } = parseInput(zLock, raw);
    return transition(actor, id, version, "archive", "pages.publish", async (p) => {
      if (p.path === "/") throw new ValidationError("Bosh sahifani arxivlab bo'lmaydi", { id: "Ruxsat yo'q" });
      return { status: "archived" };
    });
  },

  /** Version history (newest first, no content): `{ id, version, status, note, createdBy, createdAt }[]`. Permission: pages.read. */
  async versions(actor: Actor, id: string) {
    await base.getRow(actor, id, { withDeleted: true });
    return deps
      .db()
      .select({ id: pageVersions.id, version: pageVersions.version, status: pageVersions.status, note: pageVersions.note, createdBy: pageVersions.createdBy, createdAt: pageVersions.createdAt })
      .from(pageVersions)
      .where(eq(pageVersions.pageId, id))
      .orderBy(desc(pageVersions.version))
      .limit(200);
  },

  /** Alias of `versions` with an optional limit (≤ 200). */
  async listVersions(actor: Actor, id: string, opts: { limit?: number } = {}) {
    const rows = await pagesService.versions(actor, id);
    return rows.slice(0, Math.max(1, Math.min(opts.limit ?? 200, 200)));
  },

  /** One version with content (Record<Lang, PageContent>). Permission: pages.read. */
  async getVersion(actor: Actor, id: string, version: number) {
    await base.getRow(actor, id, { withDeleted: true });
    const [v] = await deps.db().select().from(pageVersions).where(and(eq(pageVersions.pageId, id), eq(pageVersions.version, version))).limit(1);
    if (!v) throw new NotFoundError("Versiya topilmadi");
    return v;
  },

  /**
   * Copies version `fromVersion` into the draft (status unchanged — publish afterwards).
   * Input: `{ fromVersion, version }` (`version` = current page version, optimistic lock). Permission: pages.update.
   */
  async restoreVersion(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    const { fromVersion, version } = parseInput(z.object({ fromVersion: z.coerce.number().int().min(1), version: z.coerce.number().int().min(0) }), raw);
    return transition(actor, id, version, "restore_version", "pages.update", async (p, tx) => {
      const [v] = await tx.select().from(pageVersions).where(and(eq(pageVersions.pageId, p.id), eq(pageVersions.version, fromVersion))).limit(1);
      if (!v) throw new NotFoundError("Versiya topilmadi");
      return { draft: parseInput(zPageContentI18n, v.content) };
    });
  },

  /**
   * Duplicate: new draft page at `path` with the source page's draft (title gets " (nusxa)" in uz).
   * Input: `{ path }`. Permission: pages.create.
   */
  async duplicate(actor: Actor, id: string, raw: unknown): Promise<PageDTO> {
    deps.authorize(actor, "pages.create");
    const { path } = parseInput(z.object({ path: zPath }), raw);
    const src = await base.getRow(actor, id);
    await assertPathFree(deps.db(), path);
    const draft = structuredClone(src.draft);
    draft.uz = { ...draft.uz, title: `${draft.uz.title} (nusxa)`.trim() };
    return withFlags((await base.create(actor, { path, draft, sortOrder: src.sortOrder })) as Page);
  },

  /** Reorder (sortOrder = index). Permission: pages.update. */
  reorder: (actor: Actor, ids: string[]) => base.reorder!(actor, ids),
};
