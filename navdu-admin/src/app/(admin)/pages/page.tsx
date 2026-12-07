import type { Metadata } from "next";
import { pagesService } from "@/server/services/pages";
import { hasPermission } from "@/server/rbac";
import { parseListQuery } from "@/components/admin/types";
import { loadList, pageActor, toServiceQuery } from "../_lib/action";
import type { SP } from "../_lib/load";
import { PagesView, type PageRow } from "./PagesView";

export const metadata: Metadata = { title: "Sahifalar" };

export default async function PagesPage({ searchParams }: { searchParams: SP }) {
  const { actor, session } = await pageActor("pages.read");
  const sp = await searchParams;
  // Chap menyudagi "Fakultetlar" havolasi: /pages?prefix=/faculties
  const prefix = typeof sp.prefix === "string" ? sp.prefix : undefined;
  const q = parseListQuery(sp, { sort: "path", size: 100, filter: prefix ? { prefix } : undefined });
  const list = await loadList<PageRow>(() => pagesService.list(actor, toServiceQuery(q)) as never, q);
  const role = session.user.role;
  return (
    <PagesView
      rows={list.rows}
      meta={list.meta}
      error={list.error}
      faculties={q.filter.prefix === "/faculties"}
      canCreate={hasPermission(role, "pages.create")}
      canPublish={hasPermission(role, "pages.publish")}
      canDelete={hasPermission(role, "pages.delete")}
    />
  );
}
