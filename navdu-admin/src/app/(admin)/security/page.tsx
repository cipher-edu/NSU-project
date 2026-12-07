import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { TabLinks } from "@/components/admin/TabLinks";
import { parseListQuery } from "@/components/admin/types";
import { loadList, pageActor, toServiceQuery } from "../_lib/action";
import type { SP } from "../_lib/load";
import { security } from "../_lib/svc";
import { BlocksView, IncidentsView, type BlockRow, type IncidentRow } from "./SecurityViews";

export const metadata: Metadata = { title: "Xavfsizlik" };

const tabs = [
  { id: "incidents", label: "Hodisalar" },
  { id: "blocks", label: "Bloklangan IP" },
];

export default async function SecurityPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = sp.tab === "blocks" ? "blocks" : "incidents";
  const { actor, session } = await pageActor("security.read");
  const canUpdate = hasPermission(session.user.role, "security.update");
  if (tab === "blocks") {
    const q = parseListQuery(sp, { sort: "-createdAt" });
    const list = await loadList<BlockRow>(() => security.ipBlocks.list(actor, toServiceQuery(q)) as never, q);
    return (
      <div>
        <TabLinks base="/security" tabs={tabs} active={tab} />
        <BlocksView rows={list.rows} meta={list.meta} error={list.error} canUpdate={canUpdate} />
      </div>
    );
  }
  const q = parseListQuery(sp, { sort: "-at", size: 50 });
  const list = await loadList<IncidentRow>(() => security.incidents.list(actor, toServiceQuery(q)) as never, q);
  return (
    <div>
      <TabLinks base="/security" tabs={tabs} active={tab} />
      <IncidentsView rows={list.rows} meta={list.meta} error={list.error} canUpdate={canUpdate} />
    </div>
  );
}
