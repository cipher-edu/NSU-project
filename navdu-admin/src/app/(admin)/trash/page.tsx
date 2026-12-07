import type { Metadata } from "next";
import { parseListQuery } from "@/components/admin/types";
import type { TrashItem } from "@/server/services/trash";
import { loadList, pageActor } from "../_lib/action";
import type { SP } from "../_lib/load";
import { trash, TRASH_TYPES } from "../_lib/svc";
import { TrashView } from "./TrashView";

export const metadata: Metadata = { title: "Savat" };

const PERIODS: Record<string, number> = { "1": 1, "7": 7, "30": 30, "90": 90 };

/** Savat — o'chirilgan yozuvlar (ruxsat xizmatda tekshiriladi). */
export default async function TrashPage({ searchParams }: { searchParams: SP }) {
  const { actor } = await pageActor("dashboard.read");
  const q = parseListQuery(await searchParams, { size: 25 });
  const days = PERIODS[q.filter.since ?? ""];
  const list = await loadList<TrashItem>(
    () =>
      trash.list(actor, {
        page: q.page,
        size: q.size,
        type: q.filter.type || undefined,
        from: days ? new Date(Date.now() - days * 86_400_000).toISOString() : undefined,
        q: q.q || undefined,
      }),
    q,
  );
  return <TrashView rows={list.rows} meta={list.meta} error={list.error} types={TRASH_TYPES} />;
}
