import type { Metadata } from "next";
import { loadCrud, type SP } from "../_lib/load";
import { loadOpen } from "../_lib/open";
import { NewsView, type NewsRow } from "./NewsView";

export const metadata: Metadata = { title: "Yangiliklar" };

export default async function NewsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const d = await loadCrud<NewsRow>("news", Promise.resolve(sp), "news.read", { sort: "-date" });
  const open = await loadOpen<NewsRow>(d.actor, "news", sp);
  return <NewsView rows={d.rows} meta={d.meta} error={d.error} initialOpen={open} initialCreate={sp.new === "1"} canCreate={d.can("news.create")} canEdit={d.can("news.update")} canDelete={d.can("news.delete")} />;
}
