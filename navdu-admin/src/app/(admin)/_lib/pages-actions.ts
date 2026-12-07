"use server";
/**
 * Sahifalar Server Actions (D2) → B2 `pagesService` (src/server/services/pages.ts).
 * Har bir o'zgarishdan keyin sayt keshini B2 xizmati o'zi yangilaydi (revalidateSite); bu yerda faqat admin ro'yxati.
 */
import { revalidatePath } from "next/cache";
import { pagesService } from "@/server/services/pages";
import type { ActionResult } from "@/components/admin/types";
import { cleanContent, emptyContent, LANGS, type PageContentI18n } from "@/components/admin/blocks";
import { PAGE_TEMPLATES } from "@/components/admin/blocks-templates";
import type { EditablePage, PageVersionRow } from "@/components/admin/BlockEditor";
import { run } from "./action";
import { toEditable, toState, type PageState } from "./pages-map";

const touch = (id?: string) => {
  revalidatePath("/pages");
  if (id) revalidatePath(`/pages/${id}`);
};

const clean = (draft: PageContentI18n): PageContentI18n =>
  Object.fromEntries(LANGS.map((l) => [l, cleanContent(draft[l] ?? emptyContent())])) as PageContentI18n;

/** Qoralamani saqlash (uch til). Optimistik qulf: eskirgan `version` → CONFLICT (409). */
export async function savePageDraft(id: string, input: { draft: PageContentI18n; version: number }): Promise<ActionResult<PageState>> {
  const r = await run(async (actor) => toState(await pagesService.update(actor, String(id), { draft: clean(input.draft), version: input.version })));
  if (r.ok) touch(id);
  return r;
}

/** Yo'lni o'zgartirish. */
export async function changePagePath(id: string, input: { path: string; version: number }): Promise<ActionResult<PageState & { path: string }>> {
  const r = await run(async (actor) => {
    const p = await pagesService.update(actor, String(id), { path: input.path, version: input.version });
    return { ...toState(p), path: p.path };
  });
  if (r.ok) touch(id);
  return r;
}

export async function publishPage(id: string, input: { version: number; note?: string }): Promise<ActionResult<PageState>> {
  const r = await run(async (actor) => toState(await pagesService.publish(actor, String(id), { version: input.version, note: input.note || undefined })));
  if (r.ok) touch(id);
  return r;
}

export async function unpublishPage(id: string, input: { version: number }): Promise<ActionResult<PageState>> {
  const r = await run(async (actor) => toState(await pagesService.unpublish(actor, String(id), { version: input.version })));
  if (r.ok) touch(id);
  return r;
}

export async function archivePage(id: string, input: { version: number }): Promise<ActionResult<PageState>> {
  const r = await run(async (actor) => toState(await pagesService.archive(actor, String(id), { version: input.version })));
  if (r.ok) touch(id);
  return r;
}

export async function listPageVersions(id: string): Promise<ActionResult<PageVersionRow[]>> {
  return run(async (actor) => {
    const rows = await pagesService.versions(actor, String(id));
    return rows.map((v) => ({ version: v.version, status: v.status, note: v.note ?? null, createdAt: new Date(v.createdAt).toISOString() }));
  });
}

/** Versiya kontenti qoralamaga ko'chiriladi (keyin e'lon qilish kerak). */
export async function restorePageVersion(id: string, input: { fromVersion: number; version: number }): Promise<ActionResult<EditablePage>> {
  const r = await run(async (actor) => toEditable(await pagesService.restoreVersion(actor, String(id), input)));
  if (r.ok) touch(id);
  return r;
}

/**
 * Yangi sahifa: `path` + o'zbekcha sarlavha; ixtiyoriy shablon (`template`) yoki boshqa sahifadan nusxa (`copyFromId`).
 * Nusxada uch tilning qoralamasi ko'chadi, uz sarlavha yangisiga almashadi.
 */
export async function createPage(input: { path: string; title: string; template?: string; copyFromId?: string }): Promise<ActionResult<{ id: string }>> {
  const r = await run(async (actor) => {
    const title = String(input.title ?? "").trim();
    const path = String(input.path ?? "").trim().toLowerCase();
    let draft: PageContentI18n | undefined;
    if (input.copyFromId) {
      const src = toEditable(await pagesService.get(actor, String(input.copyFromId)));
      draft = structuredClone(src.draft);
      draft.uz = { ...draft.uz, title };
    } else if (input.template && PAGE_TEMPLATES[input.template]) {
      draft = { uz: { ...PAGE_TEMPLATES[input.template].build(), title }, ru: emptyContent(), en: emptyContent() };
    }
    const p = await pagesService.create(actor, draft ? { path, draft: clean(draft) } : { path, title });
    return { id: p.id };
  });
  if (r.ok) touch();
  return r;
}

/** O'chirish → savat (bosh sahifa "/" o'chirilmaydi). */
export async function deletePage(id: string): Promise<ActionResult<null>> {
  const r = await run(async (actor) => {
    await pagesService.remove(actor, String(id));
    return null;
  });
  if (r.ok) touch(id);
  return r;
}
