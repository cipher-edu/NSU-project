/** Sozlamalar va media kutubxonasi (tenantsiz). */
import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { editable, i18n, inList, pk, timestamps, versioned } from "./_shared";

/**
 * Sozlamalar: kalit/qiymat (jsonb). Ma'lum kalitlar va turlari: `SettingValues` (./types.ts).
 */
export const settings = pgTable(
  "settings",
  {
    id: pk(),
    key: text("key").notNull(),
    value: jsonb("value").$type<unknown>().notNull(),
    ...timestamps,
    ...versioned,
  },
  (t) => [uniqueIndex("settings_key_uq").on(t.key)],
);

export const MEDIA_KINDS = ["image", "video", "document", "other"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Media kutubxonasi. `path` — ommaviy URL yo'li (/img/..., /nsu/... yoki /uploads/...). */
export const media = pgTable(
  "media",
  {
    id: pk(),
    path: text("path").notNull(),
    kind: text("kind", { enum: MEDIA_KINDS }).notNull().default("image"),
    mime: text("mime"),
    bytes: integer("bytes"),
    width: integer("width"),
    height: integer("height"),
    alt: i18n("alt"),
    credit: text("credit"),
    license: text("license"),
    folder: text("folder"),
    tags: text("tags").array().notNull().default([]),
    /** Yuklagan foydalanuvchi (users.id) — FK yo'q, foydalanuvchi o'chsa ham yozuv qoladi. */
    uploadedBy: uuid("uploaded_by"),
    ...editable,
  },
  (t) => [
    uniqueIndex("media_path_uq").on(t.path).where(sql`${t.deletedAt} is null`),
    index("media_folder_idx").on(t.folder),
    index("media_created_idx").on(t.createdAt),
    index("media_deleted_idx").on(t.deletedAt).where(sql`${t.deletedAt} is not null`),
    check("media_kind_chk", inList(t.kind, MEDIA_KINDS)),
  ],
);

