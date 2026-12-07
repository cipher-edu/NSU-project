import type { Metadata } from "next";
import { loadCrud, type SP } from "../_lib/load";
import { MediaView } from "./MediaView";

export const metadata: Metadata = { title: "Media" };

export default async function MediaPage({ searchParams }: { searchParams: SP }) {
  const d = await loadCrud("media", searchParams, "media.read", { sort: "-createdAt", size: 50 });
  return <MediaView rows={d.rows as never} meta={d.meta} error={d.error} canCreate={d.can("media.create")} canEdit={d.can("media.update")} canDelete={d.can("media.delete")} />;
}
