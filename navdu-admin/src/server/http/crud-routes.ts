/** Reusable REST handlers for CRUD services (admin API). */
import "server-only";
import { z } from "zod";
import type { Actor } from "../services/types";
import type { ListResult } from "../services/crud";
import { adminRoute } from "./admin";
import type { Params } from "./handler";
import { NotFoundError, ValidationError } from "./errors";
import { versionFromIfMatch } from "./lock";
import { parseListQuery, type ListQuery } from "./query";
import { created, list, ok } from "./response";
import { parseBody, readJson } from "./validation";

/** Admin JSON bodies (page drafts with big tables/html): 4 MB. */
export const ADMIN_MAX_BODY = 4 * 1024 * 1024;

export type CrudLike = {
  sortable: string[];
  filterable: string[];
  defaultSort?: string;
  hasSoftDelete?: boolean;
  list(actor: Actor, q: ListQuery): Promise<ListResult<unknown>>;
  get(actor: Actor, id: string): Promise<unknown>;
  create?(actor: Actor, input: unknown): Promise<unknown>;
  update?(actor: Actor, id: string, input: unknown): Promise<unknown>;
  remove?(actor: Actor, id: string, version?: number): Promise<unknown>;
  restore?(actor: Actor, id: string): Promise<unknown>;
  reorder?(actor: Actor, ids: string[]): Promise<void>;
  bulkUpdate?(actor: Actor, items: unknown): Promise<unknown[]>;
  bulkRemove?(actor: Actor, items: unknown): Promise<unknown[]>;
};

export type Resolver<P> = (params: P) => CrudLike;

export function listQueryFor(svc: CrudLike, url: URL): ListQuery {
  return parseListQuery(url.searchParams, { sortable: svc.sortable, filterable: svc.filterable, defaultSort: svc.defaultSort, allowDeleted: svc.hasSoftDelete !== false });
}

function versionFrom(req: Request, url: URL): number | undefined {
  const h = versionFromIfMatch(req);
  if (h !== undefined) return h;
  const v = url.searchParams.get("version");
  if (v === null) return undefined;
  if (!/^\d{1,9}$/.test(v)) throw new ValidationError("Versiya noto'g'ri", { version: "Butun son" });
  return Number(v);
}

export function collectionHandlers<P extends Params>(resolve: Resolver<P>) {
  return {
    GET: adminRoute<P>(async ({ actor, params, url }) => {
      const svc = resolve(params);
      const r = await svc.list(actor, listQueryFor(svc, url));
      return list(r.data, r.meta);
    }),
    POST: adminRoute<P>(async ({ actor, params, req }) => {
      const svc = resolve(params);
      if (!svc.create) throw new NotFoundError();
      return created(await svc.create(actor, await readJson(req, { maxBytes: ADMIN_MAX_BODY })));
    }),
  };
}

export function itemHandlers<P extends Params & { id: string }>(resolve: Resolver<P>) {
  return {
    GET: adminRoute<P>(async ({ actor, params }) => ok(await resolve(params).get(actor, params.id))),
    PATCH: adminRoute<P>(async ({ actor, params, req }) => {
      const svc = resolve(params);
      if (!svc.update) throw new NotFoundError();
      const body = (await readJson(req, { maxBytes: ADMIN_MAX_BODY })) as Record<string, unknown>;
      if (body && typeof body === "object" && body.version === undefined) {
        const v = versionFromIfMatch(req);
        if (v !== undefined) body.version = v;
      }
      return ok(await svc.update(actor, params.id, body));
    }),
    DELETE: adminRoute<P>(async ({ actor, params, req, url }) => {
      const svc = resolve(params);
      if (!svc.remove) throw new NotFoundError();
      return ok(await svc.remove(actor, params.id, versionFrom(req, url)));
    }),
  };
}

export function restoreHandler<P extends Params & { id: string }>(resolve: Resolver<P>) {
  return adminRoute<P>(async ({ actor, params }) => {
    const svc = resolve(params);
    if (!svc.restore) throw new NotFoundError();
    return ok(await svc.restore(actor, params.id));
  });
}

const zReorder = z.object({ ids: z.array(z.string()).min(1).max(500) });
export function reorderHandler<P extends Params>(resolve: Resolver<P>) {
  return adminRoute<P>(async ({ actor, params, req }) => {
    const svc = resolve(params);
    if (!svc.reorder) throw new NotFoundError();
    const { ids } = await parseBody(req, zReorder);
    await svc.reorder(actor, ids);
    return ok({ ids });
  });
}

const zBulk = z.object({ items: z.array(z.unknown()).min(1).max(200) });

/**
 * S3-07: all-or-nothing bulk ops in one transaction.
 * PATCH { items: [{ id, version, ...patch }] } → updated rows; DELETE { items: [{ id, version? } | id] } → deleted rows.
 */
export function bulkHandlers<P extends Params>(resolve: Resolver<P>) {
  return {
    PATCH: adminRoute<P>(async ({ actor, params, req }) => {
      const svc = resolve(params);
      if (!svc.bulkUpdate) throw new NotFoundError();
      const { items } = await parseBody(req, zBulk, { maxBytes: ADMIN_MAX_BODY });
      return ok({ items: await svc.bulkUpdate(actor, items) });
    }),
    DELETE: adminRoute<P>(async ({ actor, params, req }) => {
      const svc = resolve(params);
      if (!svc.bulkRemove) throw new NotFoundError();
      const { items } = await parseBody(req, zBulk);
      return ok({ items: await svc.bulkRemove(actor, items) });
    }),
  };
}
