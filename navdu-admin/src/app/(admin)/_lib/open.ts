import "server-only";
import type { Actor } from "@/server/services/types";
import { crud } from "./svc";

/** ?open=<uuid> — bitta yozuvni (ro'yxat sahifasidan qat'i nazar) drawer uchun yuklash. Topilmasa null. */
export async function loadOpen<T>(actor: Actor, resource: string, sp: Record<string, string | string[] | undefined>): Promise<T | null> {
  const id = typeof sp.open === "string" ? sp.open : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    return JSON.parse(JSON.stringify(await crud(resource).get(actor, id))) as T;
  } catch {
    return null;
  }
}
