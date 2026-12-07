"use server";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { telegram } from "./svc";

/** "Sinov xabari yuborish" — saqlangan telegram.notify sozlamasi bilan. */
export async function telegramTestAction(): Promise<ActionResult<{ sent: boolean; botConfigured: boolean; error?: string }>> {
  return run((actor) => telegram.test(actor));
}
