"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult, I18n } from "@/components/admin/types";
import { ValidationError } from "@/server/http/errors";
import { toActionError, run } from "./action";
import { uiStrings, type UiStringRow } from "./svc";

export type UiSaveItem = { key: string; value: I18n; version: number };
export type UiSaveResult = { key: string; ok: boolean; row?: UiStringRow; code?: string; message?: string };

const isI18n = (v: unknown): v is I18n => !!v && typeof v === "object" && ["uz", "ru", "en"].every((l) => typeof (v as Record<string, unknown>)[l] === "string");

/** Bir nechta matnni saqlash. Har biri alohida (o'z versiyasi bilan) — biri 409 bo'lsa, qolganlari saqlanadi. */
export async function saveUiStrings(items: UiSaveItem[], path?: string): Promise<ActionResult<UiSaveResult[]>> {
  const r = await run(async (actor) => {
    if (!Array.isArray(items) || items.length === 0 || items.length > 400) throw new ValidationError("Tanlov noto'g'ri");
    const out: UiSaveResult[] = [];
    for (const it of items) {
      if (!it || typeof it.key !== "string" || !isI18n(it.value) || typeof it.version !== "number") {
        out.push({ key: String(it?.key ?? "?"), ok: false, code: "VALIDATION", message: "Qiymat noto'g'ri" });
        continue;
      }
      try {
        const row = await uiStrings.update(actor, { key: it.key, value: it.value, version: it.version });
        out.push({ key: it.key, ok: true, row: JSON.parse(JSON.stringify(row)) as UiStringRow });
      } catch (e) {
        const err = toActionError(e);
        if (err.code === "UNAUTHORIZED" || err.code === "FORBIDDEN") throw e;
        out.push({ key: it.key, ok: false, code: err.code, message: err.message });
      }
    }
    return out;
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}

/** Bitta matnning hozirgi holati (409 dan keyin "yangisini yuklash"). */
export async function reloadUiString(key: string): Promise<ActionResult<UiStringRow | null>> {
  return run(async (actor) => {
    try {
      return await uiStrings.get(actor, String(key));
    } catch (e) {
      if ((e as { code?: string }).code === "NOT_FOUND") return null;
      throw e;
    }
  });
}
