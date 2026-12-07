import "server-only";
import type { Actor } from "@/server/services/types";
import { isAuthError } from "@/server/auth";
import type { UiRow } from "@/components/admin/UiStringsEditor";
import { uiStrings } from "./svc";

/** Interfeys matnlari (filtr — kalit predikati). Xato bo'lsa bo'sh ro'yxat + xabar. */
export async function loadUiStrings(actor: Actor, opts: { group?: string; match?: (key: string) => boolean } = {}): Promise<{ rows: UiRow[]; error: string | null }> {
  try {
    const all = await uiStrings.list(actor, opts.group ? { group: opts.group } : {});
    const rows = all
      .filter((r) => !opts.match || opts.match(r.key))
      .map((r) => ({ key: r.key, value: { uz: r.value?.uz ?? "", ru: r.value?.ru ?? "", en: r.value?.en ?? "" }, group: r.group ?? r.key.split(".")[0], version: Number(r.version ?? 1) }))
      .sort((a, b) => a.key.localeCompare(b.key));
    return { rows, error: null };
  } catch (e) {
    if (isAuthError(e)) throw e;
    return { rows: [], error: (e as Error).message || "Matnlarni yuklab bo'lmadi" };
  }
}
