"use client";
/**
 * CrudScreen — ResourceListPage + ResourceFormDrawer + umumiy CRUD Server Actions.
 * Ko'pchilik oddiy resurslar (FAQ, hamkorlar, dasturlar, setlar ...) shu bilan quriladi.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ZodType } from "zod";
import { bulkPatch, deleteRecords, saveRecord } from "@/app/(admin)/_lib/crud-actions";
import { Button, ConfirmDialog, toast } from "./_temp-ui";
import { ResourceFormDrawer, type FieldConfig, type FormValues } from "./ResourceForm";
import { ResourceListPage, type BulkAction, type Column, type FilterDef } from "./ResourceListPage";
import type { ListMeta } from "./types";

export type CrudRow = { id: string; version?: number } & Record<string, unknown>;

export type CrudScreenProps<T extends CrudRow> = {
  resource: string;
  /** revalidatePath uchun joriy yo'l. */
  path: string;
  title: string;
  description?: string;
  rows: T[];
  meta: ListMeta;
  error?: string | null;
  columns: Column<T>[];
  fields: FieldConfig[];
  schema?: ZodType;
  newValues: () => FormValues;
  /** Qatordan forma qiymatlari (default: fields nomlari bo'yicha). */
  toForm?: (row: T) => FormValues;
  /** Saqlashdan oldin qiymatlarni xizmat formatiga keltirish. */
  toPayload?: (values: FormValues, row: T | null) => FormValues;
  filters?: FilterDef[];
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  /** isActive maydoni bor — bulk faollashtirish. */
  hasActive?: boolean;
  itemName?: string;
  rowLabel?: (row: T) => string;
  onRowOpen?: (row: T) => void;
  toolbarExtra?: ReactNode;
  extraBulk?: BulkAction[];
  /** Yangi yozuv yaratilgach (masalan, tafsilot sahifasiga o'tish). */
  onCreated?: (id: string) => void;
  drawerWidth?: number;
  /** URL'dagi ?open=<id> bo'yicha darhol ochiladigan yozuv (server yuklaydi). */
  initialOpen?: T | null;
  /** URL'dagi ?new=1 — "Yangi" formasini darhol ochish. */
  initialCreate?: boolean;
  /** Drawer sarlavhasi (default: "Tahrirlash: …"). */
  formTitle?: (row: T | null) => string;
};

export function CrudScreen<T extends CrudRow>(p: CrudScreenProps<T>) {
  const router = useRouter();
  const [editing, setEditing] = useState<T | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<T | null>(null);
  const canEdit = p.canEdit ?? true;
  const { initialOpen } = p;
  useEffect(() => {
    if (initialOpen) setEditing(initialOpen);
  }, [initialOpen]);
  const { initialCreate } = p;
  useEffect(() => {
    if (initialCreate && p.canCreate !== false) setCreating(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat birinchi ochilishda
  }, [initialCreate]);

  const toForm = useMemo(
    () =>
      p.toForm ??
      ((row: T) => {
        const v: FormValues = {};
        for (const f of p.fields) v[f.name] = row[f.name] ?? null;
        return v;
      }),
    [p.toForm, p.fields],
  );

  const versions = useMemo(() => new Map(p.rows.map((r) => [r.id, Number(r.version ?? 0)])), [p.rows]);

  const bulk: BulkAction[] = [
    ...(p.hasActive && canEdit
      ? [
          { key: "on", label: "Faollashtirish", run: (ids: string[]) => bulkPatch(p.resource, ids.map((id) => ({ id, version: versions.get(id) ?? 0 })), { isActive: true }, p.path) },
          { key: "off", label: "Nofaol qilish", run: (ids: string[]) => bulkPatch(p.resource, ids.map((id) => ({ id, version: versions.get(id) ?? 0 })), { isActive: false }, p.path) },
        ]
      : []),
    ...(p.extraBulk ?? []),
    ...(p.canDelete !== false
      ? [
          {
            key: "del",
            label: "O'chirish",
            tone: "danger" as const,
            confirm: (n: number) => `${n} ta yozuv o'chiriladi. Davom etasizmi?`,
            run: (ids: string[]) => deleteRecords(p.resource, ids, p.path),
          },
        ]
      : []),
  ];

  const open = (row: T) => (p.onRowOpen ? p.onRowOpen(row) : setEditing(row));
  const label = (row: T) => p.rowLabel?.(row) ?? String((row as Record<string, unknown>).slug ?? row.id);
  const formOpen = creating || !!editing;
  const readOnlyDrawer = !!editing && !canEdit;
  const initial = useMemo(() => (editing ? toForm(editing) : creating ? p.newValues() : {}), [editing, creating, toForm, p]);

  return (
    <>
      <ResourceListPage<T>
        title={p.title}
        description={p.description}
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        columns={p.columns}
        getRowId={(r) => r.id}
        filters={p.filters}
        bulkActions={bulk}
        onCreate={p.canCreate !== false ? () => setCreating(true) : undefined}
        createLabel={p.itemName}
        onRowClick={open}
        searchPlaceholder={p.searchPlaceholder}
        emptyTitle={p.emptyTitle}
        emptyDescription={p.emptyDescription}
        toolbarExtra={p.toolbarExtra}
        rowActions={(r) => (
          <span className="inline-flex gap-1">
            {canEdit && (
              <Button size="sm" variant="ghost" onClick={() => open(r)} aria-label="Tahrirlash" title="Tahrirlash">
                ✎
              </Button>
            )}
            {p.canDelete !== false && (
              <Button size="sm" variant="ghost" onClick={() => setDeleting(r)} aria-label="O'chirish" title="O'chirish">
                ✕
              </Button>
            )}
          </span>
        )}
      />
      <ResourceFormDrawer
        open={formOpen}
        title={p.formTitle ? p.formTitle(editing) : editing ? `${readOnlyDrawer ? "Ko'rish" : "Tahrirlash"}: ${label(editing)}` : `Yangi ${p.itemName?.toLowerCase() ?? "yozuv"}`}
        onClose={() => {
          setEditing(null);
          setCreating(false);
          if (typeof window !== "undefined" && (new URLSearchParams(window.location.search).has("open") || new URLSearchParams(window.location.search).has("new"))) {
            const u = new URL(window.location.href);
            u.searchParams.delete("open");
            u.searchParams.delete("new");
            router.replace(u.pathname + u.search, { scroll: false });
          }
        }}
        width={p.drawerWidth}
        fields={readOnlyDrawer ? p.fields.map((f) => ({ ...f, disabled: true })) : p.fields}
        hideFooter={readOnlyDrawer}
        disableHotkey={readOnlyDrawer}
        schema={p.schema}
        initial={initial}
        onReload={() => {
          setEditing(null);
          router.refresh();
        }}
        onSubmit={(values) => {
          const payload = p.toPayload ? p.toPayload(values, editing) : values;
          return saveRecord(p.resource, editing?.id ?? null, editing ? { ...payload, version: editing.version } : payload, p.path);
        }}
        onSuccess={(d) => {
          const wasNew = !editing;
          router.refresh();
          if (wasNew && p.onCreated && d && typeof d === "object" && "id" in d) p.onCreated(String((d as { id: unknown }).id));
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="O'chirishni tasdiqlang"
        body={deleting ? `"${label(deleting)}" o'chiriladi.` : ""}
        confirmLabel="O'chirish"
        tone="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          const row = deleting;
          setDeleting(null);
          if (!row) return;
          const r = await deleteRecords(p.resource, [row.id], p.path);
          if (r.ok) {
            toast.success("O'chirildi");
            router.refresh();
          } else toast.error(r.message);
        }}
      />
    </>
  );
}
