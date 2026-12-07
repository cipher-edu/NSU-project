import "server-only";
import type { Actor } from "@/server/services/types";
import { isAuthError } from "@/server/auth";
import { settings } from "./svc";

/** Sozlama qiymati va versiyasi; yo'q bo'lsa null (forma bo'sh qiymatlar bilan ochiladi). */
export async function loadSetting<T>(actor: Actor, key: string): Promise<{ value: T | null; version: number | null; error: string | null }> {
  try {
    const row = await settings.get<T>(actor, key);
    return { value: row.value, version: row.version, error: null };
  } catch (e) {
    if (isAuthError(e)) throw e;
    const code = (e as { code?: string }).code;
    if (code === "NOT_FOUND") return { value: null, version: null, error: null };
    return { value: null, version: null, error: (e as Error).message || "Sozlamani yuklab bo'lmadi" };
  }
}
