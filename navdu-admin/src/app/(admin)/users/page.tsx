import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { parseListQuery } from "@/components/admin/types";
import { loadList, pageActor, toServiceQuery } from "../_lib/action";
import type { SP } from "../_lib/load";
import { users } from "../_lib/svc";
import { UsersView, type UserRow } from "./UsersView";

export const metadata: Metadata = { title: "Foydalanuvchilar" };

export default async function UsersPage({ searchParams }: { searchParams: SP }) {
  const { actor, session } = await pageActor("users.read");
  const q = parseListQuery(await searchParams, { sort: "name" });
  const list = await loadList<UserRow>(() => users.read.list(actor, toServiceQuery(q)) as never, q);
  return <UsersView rows={list.rows} meta={list.meta} error={list.error} meId={session.user.id} canUpdate={hasPermission(session.user.role, "users.update")} canCreate={hasPermission(session.user.role, "users.create")} />;
}
