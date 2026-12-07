"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/admin/types";
import { ValidationError } from "@/server/http/errors";
import { run } from "./action";
import { navigation, type NavTree, type NavTreeInput } from "./svc";

const MAX_NODES = 500;

function check(items: unknown, depth: number, count: { n: number }): void {
  if (!Array.isArray(items)) throw new ValidationError("Daraxt noto'g'ri");
  if (depth > navigation.maxDepth && items.length) throw new ValidationError(`Menyu ko'pi bilan ${navigation.maxDepth} darajali bo'lishi mumkin`);
  for (const it of items as NavTreeInput[]) {
    if (++count.n > MAX_NODES) throw new ValidationError("Menyu bandlari juda ko'p");
    if (!it || typeof it !== "object" || !it.label || typeof it.label.uz !== "string") throw new ValidationError("Band nomi noto'g'ri");
    check(it.children ?? [], depth + 1, count);
  }
}

/** Butun menyu daraxtini bitta so'rovda saqlash (tartib, ota, maydonlar). `stamp` — optimistik qulf (eskirgan bo'lsa 409). */
export async function saveNavTree(items: NavTreeInput[], stamp: string | null): Promise<ActionResult<NavTree>> {
  const r = await run(async (actor) => {
    check(items, 1, { n: 0 });
    return navigation.save(actor, items, typeof stamp === "string" ? stamp : null);
  });
  if (r.ok) revalidatePath("/navigation");
  return r;
}
