"use client";
/** B4: Savat — o'chirilgan yozuvlar ro'yxati, tiklash (bittalab va ommaviy), ota yozuv o'chirilgan bo'lsa so'raydi. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ResourceListPage } from "@/components/admin/ResourceListPage";
import { Badge, Button, ConfirmDialog, toast } from "@/components/admin/_temp-ui";
import { formatDateTime, formatRelative, type ListMeta } from "@/components/admin/types";
import type { TrashItem } from "@/server/services/trash";
import { bulkRestoreTrash, restoreTrashItem, type ParentRef } from "../_lib/trash-actions";

type Opt = { value: string; label: string };
const rowId = (r: TrashItem) => `${r.type}:${r.id}`;

export function TrashView(p: { rows: TrashItem[]; meta: ListMeta; error: string | null; types: Opt[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ item: TrashItem; parents: ParentRef[] } | null>(null);

  const restore = async (item: TrashItem, withParents = false) => {
    setBusy(rowId(item));
    const r = await restoreTrashItem(item.type, item.id, withParents);
    setBusy(null);
    if (!r.ok) return toast.error(r.message);
    if (!r.data.restored) return setAsk({ item, parents: r.data.parents });
    const n = r.data.restoredParents.length;
    toast.success(n ? `“${item.name}” va ${n} ta yuqori yozuv tiklandi` : `“${item.name}” tiklandi`);
    router.refresh();
  };

  return (
    <>
      <ResourceListPage<TrashItem>
        title="Savat"
        description="O'chirilgan yozuvlar shu yerda saqlanadi — hech narsa butunlay o'chirilmaydi. Kerakligini tiklang."
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={rowId}
        searchPlaceholder="Nomi bo'yicha qidirish…  /"
        emptyTitle="Savat bo'sh"
        emptyDescription="O'chirilgan yozuvlar bu yerda ko'rinadi va ularni tiklash mumkin."
        columns={[
          { key: "type", header: "Turi", width: 150, cell: (r) => <Badge tone="gray">{r.typeLabel}</Badge> },
          {
            key: "name",
            header: "Nomi",
            cell: (r) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{r.name}</span>
                {r.parent ? (
                  <span className="truncate text-xs text-[var(--mk-fg-subtle)]">
                    {r.parent.typeLabel}: {r.parent.name}
                    {r.parent.deleted ? <span className="ml-1 text-[var(--mk-warning-fg)]">(o&apos;chirilgan)</span> : null}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "deletedBy",
            header: "Kim o'chirdi",
            cell: (r) => (r.deletedBy ? <span title={r.deletedBy.login ?? ""}>{r.deletedBy.name ?? r.deletedBy.login}</span> : <span className="text-[var(--mk-fg-subtle)]">noma&apos;lum</span>),
          },
          { key: "deletedAt", header: "Qachon", width: 130, cell: (r) => <span title={formatDateTime(r.deletedAt)}>{formatRelative(r.deletedAt)}</span> },
        ]}
        rowActions={(r) =>
          r.canRestore ? (
            <Button size="sm" disabled={busy === rowId(r)} onClick={() => restore(r)}>
              {busy === rowId(r) ? "Tiklanmoqda…" : "Tiklash"}
            </Button>
          ) : null
        }
        filters={[
          { key: "type", label: "Turi", options: p.types },
          {
            key: "since",
            label: "Davr",
            options: [
              { value: "1", label: "Oxirgi 24 soat" },
              { value: "7", label: "Oxirgi 7 kun" },
              { value: "30", label: "Oxirgi 30 kun" },
              { value: "90", label: "Oxirgi 90 kun" },
            ],
          },
        ]}
        bulkActions={
          p.rows.some((r) => r.canRestore)
            ? [
                {
                  key: "restore",
                  label: "Tiklash",
                  tone: "primary",
                  confirm: (n) => `${n} ta yozuv tiklanadi. O'chirilgan yuqori yozuvlar (masalan, yuqori menyu bandi) ham birga tiklanadi.`,
                  run: async (ids) => {
                    const items = ids.map((x) => {
                      const [type, id] = x.split(":");
                      return { type, id };
                    });
                    const r = await bulkRestoreTrash(items, true);
                    if (!r.ok) return r;
                    if (r.data.failed) toast.error(`${r.data.failed} ta yozuv tiklanmadi: ${r.data.results.find((x) => !x.ok)?.message ?? ""}`);
                    router.refresh();
                    return r;
                  },
                },
              ]
            : undefined
        }
      />
      <ConfirmDialog
        open={!!ask}
        title="Yuqori yozuv ham o'chirilgan"
        confirmLabel="Ikkalasini tiklash"
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          const a = ask;
          setAsk(null);
          if (a) restore(a.item, true);
        }}
        body={
          ask ? (
            <div className="flex flex-col gap-2">
              <p>
                “{ask.item.name}” tiklansa ham saytda ko&apos;rinmaydi, chunki quyidagilar o&apos;chirilgan:
              </p>
              <ul className="list-disc pl-5">
                {ask.parents.map((x) => (
                  <li key={x.id}>
                    {x.typeLabel}: <b>{x.name}</b>
                  </li>
                ))}
              </ul>
              <p>Ularni ham birga tiklaysizmi?</p>
            </div>
          ) : null
        }
      />
    </>
  );
}
