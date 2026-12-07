"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { settings } from "./svc";

/** Sozlamani saqlash (upsert, optimistik qulf: eski version → 409 CONFLICT). */
export async function saveSetting(key: string, value: unknown, version: number | null, path?: string): Promise<ActionResult<{ version: number }>> {
  if (typeof key !== "string" || !/^[a-z][a-zA-Z0-9_.-]{1,63}$/.test(key)) return { ok: false, code: "VALIDATION", message: "Noto'g'ri kalit" };
  const r = await run(async (actor) => {
    const row = await settings.set(actor, key, value, version);
    return { version: row.version };
  });
  if (r.ok && path) revalidatePath(path);
  return r;
}
