import type { Metadata } from "next";
import { TabLinks } from "@/components/admin/TabLinks";
import { loadCrud, type SP } from "../_lib/load";
import { ProgramsList, type ProgramRow } from "./ProgramsList";

export const metadata: Metadata = { title: "Ta'lim dasturlari" };

export default async function ProgramsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const level = sp.tab === "master" ? "master" : "bachelor";
  const d = await loadCrud<ProgramRow>("programs", Promise.resolve(sp), "programs.read", { sort: "sortOrder", size: 100 }, { level });
  return (
    <div>
      <TabLinks
        base="/programs"
        active={level}
        tabs={[
          { id: "bachelor", label: "Bakalavriat" },
          { id: "master", label: "Magistratura" },
        ]}
      />
      <ProgramsList level={level} rows={d.rows} meta={d.meta} error={d.error} canCreate={d.can("programs.create")} canEdit={d.can("programs.update")} canDelete={d.can("programs.delete")} />
    </div>
  );
}
