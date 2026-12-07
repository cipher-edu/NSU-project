"use server";
/** B4: Savat — restore via `trashService` (permission/scope/audit in the service). */
import { revalidatePath } from "next/cache";
import { ConflictError } from "@/server/http/errors";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { trash } from "./svc";

export type ParentRef = { type: string; typeLabel: string; id: string; name: string };
export type RestoreResult = { restored: true; restoredParents: { type: string; id: string }[] } | { restored: false; parents: ParentRef[] };

/** A deleted parent is not an error for the UI: it returns `{ restored: false, parents }` so the screen can ask. */
export async function restoreTrashItem(type: string, id: string, withParents = false): Promise<ActionResult<RestoreResult>> {
  const r = await run(async (actor): Promise<RestoreResult> => {
    try {
      const x = await trash.restore(actor, { type, id, withParents });
      return { restored: true, restoredParents: x.restoredParents };
    } catch (e) {
      if (e instanceof ConflictError && e.details?.reason === "PARENT_DELETED") return { restored: false, parents: e.details.parents as ParentRef[] };
      throw e;
    }
  });
  if (r.ok && r.data.restored) revalidatePath("/trash");
  return r;
}

export async function bulkRestoreTrash(items: { type: string; id: string }[], withParents = false): Promise<ActionResult<{ restored: number; failed: number; results: { type: string; id: string; ok: boolean; message?: string }[] }>> {
  const r = await run((actor) => trash.bulkRestore(actor, { items, withParents }));
  if (r.ok) revalidatePath("/trash");
  return r;
}
