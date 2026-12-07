"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ResourceListPage, type BulkAction } from "@/components/admin/ResourceListPage";
import { ActiveBadge, LangDots } from "@/components/admin/cells";
import type { ListMeta } from "@/components/admin/types";
import { bulkPatch, deleteRecords } from "../_lib/crud-actions";

export type ProgramContent = { name: string; meta: string; title: string; facts: string[][]; sections: { id: string; title: string; html: string }[] };
export type ProgramRow = {
  id: string;
  level: "bachelor" | "master";
  slug: string;
  code: string;
  data: Partial<Record<"uz" | "ru" | "en", ProgramContent>>;
  sortOrder: number;
  isActive: boolean;
  version: number;
};

export function ProgramsList(p: { level: string; rows: ProgramRow[]; meta: ListMeta; error: string | null; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const versions = useMemo(() => new Map(p.rows.map((r) => [r.id, r.version])), [p.rows]);
  const bulk: BulkAction[] = [
    ...(p.canEdit
      ? [
          { key: "on", label: "Faollashtirish", run: (ids: string[]) => bulkPatch("programs", ids.map((id) => ({ id, version: versions.get(id) ?? 0 })), { isActive: true }, "/programs") },
          { key: "off", label: "Nofaol qilish", run: (ids: string[]) => bulkPatch("programs", ids.map((id) => ({ id, version: versions.get(id) ?? 0 })), { isActive: false }, "/programs") },
        ]
      : []),
    ...(p.canDelete
      ? [{ key: "del", label: "O'chirish", tone: "danger" as const, confirm: (n: number) => `${n} ta dastur savatga o'tkaziladi. Davom etasizmi?`, run: (ids: string[]) => deleteRecords("programs", ids, "/programs") }]
      : []),
  ];
  return (
    <ResourceListPage<ProgramRow>
      title={p.level === "master" ? "Magistratura dasturlari" : "Bakalavriat dasturlari"}
      description="Saytdagi ta'lim yo'nalishlari sahifalari. Tartib — sortOrder bo'yicha (saytda nom bo'yicha saralanadi)."
      rows={p.rows}
      meta={p.meta}
      error={p.error}
      getRowId={(r) => r.id}
      bulkActions={bulk}
      onCreate={p.canCreate ? () => router.push(`/programs/new?level=${p.level}`) : undefined}
      createLabel="Dastur"
      onRowClick={(r) => router.push(`/programs/${r.id}`)}
      searchPlaceholder="Nomi, kod yoki slug…  /"
      emptyTitle="Dastur yo'q"
      columns={[
        { key: "sortOrder", header: "#", sortable: true, width: 50, align: "right", cell: (r) => r.sortOrder },
        { key: "name", header: "Nomi", cell: (r) => <span className="font-medium">{r.data?.uz?.name || r.data?.ru?.name || r.slug}</span> },
        { key: "code", header: "Kod", sortable: true, cell: (r) => <span className="font-mono text-xs">{r.code || "—"}</span> },
        { key: "slug", header: "Slug", cell: (r) => <span className="font-mono text-xs text-[var(--mk-fg-muted)]">{r.slug}</span> },
        { key: "langs", header: "Tillar", cell: (r) => <LangDots value={{ uz: r.data?.uz?.name, ru: r.data?.ru?.name, en: r.data?.en?.name }} /> },
        { key: "isActive", header: "Holat", cell: (r) => <ActiveBadge value={r.isActive} /> },
      ]}
    />
  );
}
