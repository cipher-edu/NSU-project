import "server-only";
import type { Page } from "@/db/schema/types";
import { LANGS, normalizeContent, type PageContentI18n } from "@/components/admin/blocks";
import type { EditablePage } from "@/components/admin/BlockEditor";

const sameContent = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

/** Bazadagi sahifa → muharrir shakli (uch til to'liq, bloklarga id). */
export function toEditable(p: Page): EditablePage {
  const draft = Object.fromEntries(LANGS.map((l) => [l, normalizeContent(p.draft?.[l])])) as PageContentI18n;
  return {
    id: p.id,
    path: p.path,
    status: p.status,
    version: p.version,
    draft,
    hasPublished: !!p.published,
    hasUnpublishedChanges: !p.published || !sameContent(p.draft, p.published),
    publishedAt: iso(p.publishedAt),
    updatedAt: iso(p.updatedAt),
  };
}

/** Holat amallaridan keyin muharrirga qaytadigan qisqa ma'lumot. */
export function toState(p: Page) {
  return {
    version: p.version,
    status: p.status,
    hasPublished: !!p.published,
    hasUnpublishedChanges: !p.published || !sameContent(p.draft, p.published),
    publishedAt: iso(p.publishedAt),
    updatedAt: iso(p.updatedAt) ?? new Date().toISOString(),
  };
}
export type PageState = ReturnType<typeof toState>;
