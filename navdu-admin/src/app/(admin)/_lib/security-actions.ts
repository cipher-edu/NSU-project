"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { security } from "./svc";

export async function blockIp(values: { ip: string; minutes: number; reason: string }): Promise<ActionResult> {
  const r = await run((actor) => security.ipBlocks.create(actor, values));
  if (r.ok) revalidatePath("/security");
  return r;
}

export async function unblockIp(ip: string): Promise<ActionResult> {
  const r = await run((actor) => security.ipBlocks.remove(actor, String(ip)));
  if (r.ok) revalidatePath("/security");
  return r;
}
