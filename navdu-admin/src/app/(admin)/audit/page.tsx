import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { parseListQuery } from "@/components/admin/types";
import { loadList, pageActor, toServiceQuery } from "../_lib/action";
import type { SP } from "../_lib/load";
import { audit, users as usersSvc } from "../_lib/svc";
import { AuditView, type AuditRow } from "./AuditView";

export const metadata: Metadata = { title: "Audit" };

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  const { actor, session } = await pageActor("audit.read");
  const q = parseListQuery(await searchParams, { sort: "-at", size: 50 });
  const list = await loadList<AuditRow>(() => audit.list(actor, toServiceQuery(q)) as never, q);
  const users: { value: string; label: string }[] = [];
  if (hasPermission(session.user.role, "users.read")) {
    try {
      const u = await usersSvc.read.list(actor, { page: 1, size: 100, sort: [], filter: {} });
      for (const x of u.data as { id: string; name: string }[]) users.push({ value: x.id, label: x.name });
    } catch {
      /* ixtiyoriy */
    }
  }
  return <AuditView rows={list.rows} meta={list.meta} error={list.error} users={users} />;
}
