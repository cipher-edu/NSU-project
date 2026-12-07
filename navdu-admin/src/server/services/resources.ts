/**
 * Media service + generic CRUD registry (REST `/api/v1/admin/:resource`).
 * D1/D2 Server Actions may also resolve services through `crudRegistry`.
 */
import { z } from "zod";
import type { PgTable } from "drizzle-orm/pg-core";
import { media, MEDIA_KINDS } from "../../db/schema";
import { createCrudService } from "./crud";
import { defaultDeps } from "./deps";
import { leadsService } from "./leads";
import { navigationService } from "./navigation";
import { newsService } from "./news";
import { programsService } from "./programs";
import { i18nOpt, zPath, zTags, zText } from "./schemas";

const mediaBase = z.object({
  alt: i18nOpt(500).optional(),
  credit: zText(300).nullable().optional(),
  license: zText(200).nullable().optional(),
  folder: zText(100).nullable().optional(),
  tags: zTags.optional(),
});

/**
 * Media library metadata. Files are uploaded via `uploadMedia(actor, formData)` (src/server/upload);
 * `create` registers an existing site path (`/img/…`, `/nsu/…`, `/files/…`, `/uploads/…` or https).
 * list: sort createdAt/updatedAt/bytes; filter kind, folder; q: path/alt/folder. Permission: media.*. Not revalidating the site.
 */
export const mediaService = createCrudService({
  table: media,
  entity: "media",
  resource: "media",
  createSchema: mediaBase.extend({
    path: zPath.refine((v) => v.length > 0, "Yo'l majburiy"),
    kind: z.enum(MEDIA_KINDS).optional(),
    mime: zText(100).nullable().optional(),
    bytes: z.number().int().min(0).nullable().optional(),
    width: z.number().int().min(1).nullable().optional(),
    height: z.number().int().min(1).nullable().optional(),
  }),
  updateSchema: mediaBase.partial(),
  sortable: { createdAt: media.createdAt, updatedAt: media.updatedAt, bytes: media.bytes },
  defaultSort: "-createdAt",
  filterable: { kind: media.kind, folder: media.folder },
  searchable: [media.path, media.alt, media.folder],
  prepareCreate: (input, { actor }) => ({ ...input, uploadedBy: actor.userId }),
  revalidate: false,
  deps: defaultDeps,
});

type AnyCrud = ReturnType<typeof createCrudService<PgTable, z.ZodType, z.ZodType, unknown>>;

/**
 * URL segment → service. `news`, `programs`, `leads`, `navigation`, `media`.
 * Special resources (pages, ui-strings, settings, users, audit-log, security-*, trash, stats) have their own routes.
 */
export const crudRegistry = {
  news: newsService,
  programs: programsService,
  leads: leadsService,
  navigation: navigationService,
  media: mediaService,
} as unknown as Record<string, AnyCrud>;

export type CrudResourceName = "news" | "programs" | "leads" | "navigation" | "media";
