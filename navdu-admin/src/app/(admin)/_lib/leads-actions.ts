"use server";
import { leadsService } from "@/server/services/leads";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";

/** Arizalar CSV (joriy filtr bo'yicha, ko'pi bilan 10 000 ta). Audit qilinadi; UTF-8 BOM + Toshkent vaqti. */
export async function exportLeadsCsv(filter: { status?: string; kind?: string; from?: string; to?: string; q?: string }): Promise<ActionResult<{ csv: string; count: number; filename: string }>> {
  return run((actor) =>
    leadsService.exportCsv(actor, {
      status: filter?.status || undefined,
      kind: filter?.kind || undefined,
      from: filter?.from || undefined,
      to: filter?.to || undefined,
      q: filter?.q || undefined,
    }),
  );
}
