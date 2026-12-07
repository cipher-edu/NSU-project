"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { CrudScreen, type CrudRow } from "@/components/admin/CrudScreen";
import { Badge, Button, inputCls, toast } from "@/components/admin/_temp-ui";
import type { FieldConfig } from "@/components/admin/ResourceForm";
import { LEAD_KIND_LABEL, LEAD_STATUS_META } from "@/components/admin/status";
import { formatDateTime, formatRelative, type ListMeta } from "@/components/admin/types";
import { bulkPatch, saveRecord } from "../_lib/crud-actions";
import { exportLeadsCsv } from "../_lib/leads-actions";

export type LeadRow = CrudRow & {
  number: string;
  kind: string;
  name: string;
  phone: string;
  email: string | null;
  level: string | null;
  subject: string | null;
  message: string;
  lang: string;
  sourcePath: string | null;
  status: string;
  note: string | null;
  ip: string | null;
  userAgent: string | null;
  telegramSent: boolean;
  createdAt: string;
};

const opts = (o: Record<string, { label: string } | string>) => Object.entries(o).map(([value, l]) => ({ value, label: typeof l === "string" ? l : l.label }));
const LANG: Record<string, string> = { uz: "O'zbekcha", ru: "Русский", en: "English" };

const fields: FieldConfig[] = [
  { name: "status", label: "Holat", kind: "select", required: true, span: 2, options: opts(LEAD_STATUS_META) },
  { name: "createdAtText", label: "Kelgan vaqti", kind: "text", disabled: true, span: 2 },
  { name: "note", label: "Xodim izohi (ichki)", kind: "textarea", help: "Faqat admin panelda ko'rinadi" },
  { name: "name", label: "Ism", kind: "text", disabled: true, span: 2 },
  { name: "phone", label: "Telefon", kind: "text", disabled: true, span: 2 },
  { name: "email", label: "Email", kind: "text", disabled: true, span: 2 },
  { name: "kindText", label: "Turi", kind: "text", disabled: true, span: 2 },
  { name: "level", label: "Daraja / bosqich", kind: "text", disabled: true, span: 2, visible: (v) => !!v.level },
  { name: "subject", label: "Mavzu / yo'nalish", kind: "text", disabled: true, span: 2, visible: (v) => !!v.subject },
  { name: "message", label: "Xabar", kind: "textarea", disabled: true },
  { name: "langText", label: "Til", kind: "text", disabled: true, span: 2 },
  { name: "sourcePath", label: "Qaysi sahifadan", kind: "text", disabled: true, span: 2 },
  { name: "telegramText", label: "Telegram xabarnomasi", kind: "text", disabled: true, span: 2 },
  { name: "ip", label: "IP manzil", kind: "text", disabled: true, span: 2 },
  { name: "userAgent", label: "Brauzer", kind: "textarea", disabled: true, visible: (v) => !!v.userAgent },
];

const schema = z.object({ status: z.string({ error: "Holatni tanlang" }).min(1, "Holatni tanlang"), note: z.string().max(5000, "Ko'pi bilan 5000 belgi").nullable().optional() }).loose();

export function LeadsView(p: { rows: LeadRow[]; meta: ListMeta; error: string | null; initialOpen: LeadRow | null; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const versions = useMemo(() => new Map(p.rows.map((r) => [r.id, Number(r.version ?? 0)])), [p.rows]);

  const setStatus = async (r: LeadRow, status: string) => {
    const res = await saveRecord("leads", r.id, { status, version: r.version }, "/leads");
    if (res.ok) toast.success(`${r.number}: ${LEAD_STATUS_META[status]?.label ?? status}`);
    else toast.error(res.code === "CONFLICT" ? "Arizani boshqa foydalanuvchi o'zgartirgan — ro'yxat yangilandi" : res.message);
    router.refresh();
  };

  const exportCsv = async () => {
    setExporting(true);
    const r = await exportLeadsCsv({ status: sp.get("f.status") ?? undefined, kind: sp.get("f.kind") ?? undefined, q: sp.get("q") ?? undefined });
    setExporting(false);
    if (!r.ok) return toast.error(r.message);
    const blob = new Blob([r.data.csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `arizalar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast.success(`${r.data.count} ta ariza eksport qilindi`);
  };

  const bulkStatus = (status: string) => (ids: string[]) => bulkPatch("leads", ids.map((id) => ({ id, version: versions.get(id) ?? 0 })), { status }, "/leads");

  return (
    <CrudScreen<LeadRow>
      resource="leads"
      path="/leads"
      title="Arizalar"
      description="Saytdagi qabul va aloqa formalari orqali kelgan murojaatlar. Yangilari birinchi."
      itemName="Ariza"
      {...p}
      canCreate={false}
      drawerWidth={640}
      columns={[
        { key: "number", header: "Raqam", width: 130, cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: "createdAt", header: "Vaqt", sortable: true, width: 120, cell: (r) => <span title={formatDateTime(r.createdAt)}>{formatRelative(r.createdAt)}</span> },
        { key: "name", header: "Ism", sortable: true, cell: (r) => <span className="font-medium">{r.name}</span> },
        {
          key: "phone",
          header: "Telefon",
          cell: (r) => (
            <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap tabular-nums text-[var(--mk-link)] hover:underline">
              {r.phone}
            </a>
          ),
        },
        { key: "kind", header: "Turi", cell: (r) => <Badge tone={r.kind === "admission" ? "violet" : "gray"}>{LEAD_KIND_LABEL[r.kind] ?? r.kind}</Badge> },
        {
          key: "message",
          header: "Xabar",
          cell: (r) => (
            <span className="block max-w-[280px] truncate text-xs text-[var(--mk-fg-muted)]" title={r.message}>
              {[r.level, r.subject].filter(Boolean).join(" · ")}
              {r.level || r.subject ? " — " : ""}
              {r.message || "—"}
            </span>
          ),
        },
        {
          key: "status",
          header: "Holat",
          sortable: true,
          cell: (r) =>
            p.canEdit ? (
              <select aria-label={`${r.number} holati`} value={r.status} onClick={(e) => e.stopPropagation()} onChange={(e) => void setStatus(r, e.target.value)} className={`${inputCls} h-7 w-auto py-0 text-xs`}>
                {opts(LEAD_STATUS_META).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <Badge tone={LEAD_STATUS_META[r.status]?.tone}>{LEAD_STATUS_META[r.status]?.label ?? r.status}</Badge>
            ),
        },
      ]}
      filters={[
        { key: "status", label: "Holat", options: opts(LEAD_STATUS_META) },
        { key: "kind", label: "Turi", options: opts(LEAD_KIND_LABEL) },
      ]}
      toolbarExtra={
        <Button size="sm" loading={exporting} onClick={() => void exportCsv()} title="Joriy filtr bo'yicha CSV">
          ⭳ CSV eksport
        </Button>
      }
      extraBulk={
        p.canEdit
          ? [
              { key: "inprog", label: "Ishlanmoqda", run: bulkStatus("in_progress") },
              { key: "done", label: "Yakunlandi", run: bulkStatus("done") },
              { key: "rejected", label: "Rad etildi", run: bulkStatus("rejected") },
            ]
          : []
      }
      fields={fields}
      schema={schema}
      newValues={() => ({})}
      toForm={(r) => ({
        status: r.status,
        note: r.note ?? "",
        createdAtText: formatDateTime(r.createdAt),
        name: r.name,
        phone: r.phone,
        email: r.email ?? "—",
        kindText: LEAD_KIND_LABEL[r.kind] ?? r.kind,
        level: r.level ?? "",
        subject: r.subject ?? "",
        message: r.message || "—",
        langText: LANG[r.lang] ?? r.lang,
        sourcePath: r.sourcePath ?? "—",
        telegramText: r.telegramSent ? "Yuborilgan" : "Yuborilmagan",
        ip: r.ip ?? "—",
        userAgent: r.userAgent ?? "",
      })}
      toPayload={(v) => ({ status: v.status, note: String(v.note ?? "").trim() || null })}
      formTitle={(r) => (r ? `Ariza ${r.number} — ${r.name}` : "Ariza")}
      rowLabel={(r) => `${r.number} (${r.name})`}
      searchPlaceholder="Raqam, ism, telefon yoki email…  /"
      emptyTitle="Hali ariza yo'q"
      emptyDescription="Saytdagi formadan ariza kelganda shu yerda ko'rinadi."
    />
  );
}
