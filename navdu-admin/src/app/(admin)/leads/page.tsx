import type { Metadata } from "next";
import { loadCrud, type SP } from "../_lib/load";
import { loadOpen } from "../_lib/open";
import { LeadsView, type LeadRow } from "./LeadsView";

export const metadata: Metadata = { title: "Arizalar" };

export default async function LeadsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const d = await loadCrud<LeadRow>("leads", Promise.resolve(sp), "leads.read", { sort: "-createdAt" });
  const open = await loadOpen<LeadRow>(d.actor, "leads", sp);
  return <LeadsView rows={d.rows} meta={d.meta} error={d.error} initialOpen={open} canEdit={d.can("leads.update")} canDelete={d.can("leads.delete")} />;
}
