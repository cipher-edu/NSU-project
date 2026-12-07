"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { ResourceListPage } from "@/components/admin/ResourceListPage";
import { ResourceFormDrawer } from "@/components/admin/ResourceForm";
import { Badge, Button, ConfirmDialog, toast } from "@/components/admin/_temp-ui";
import { formatDateTime, formatRelative, type ListMeta } from "@/components/admin/types";
import { blockIp, unblockIp } from "../_lib/security-actions";

export type IncidentRow = { id: string; at: string; ip: string; kind: string; field: string | null; sample: string | null; userAgent: string | null; origin: string | null; path: string | null; blocked: boolean };
export type BlockRow = { ip: string; until: string; reason: string | null; createdAt: string; createdBy?: string | null };

const KIND: Record<string, string> = { xss: "XSS", sqli: "SQL inyeksiya", traversal: "Path traversal", rate_limit: "Limit oshdi", origin: "Begona Origin", bot: "Bot", oversize: "Katta so'rov" };

const blockFields = [
  { name: "ip", label: "IP manzil", kind: "text" as const, required: true },
  { name: "minutes", label: "Muddat (daqiqa)", kind: "number" as const, required: true, span: 2 as const, help: "1440 = 1 kun, 10080 = 1 hafta" },
  { name: "reason", label: "Sabab", kind: "text" as const, required: true },
];
const blockSchema = z.object({ ip: z.string().trim().min(3, "IP kiriting"), minutes: z.number({ error: "Majburiy" }).int().min(1).max(525600), reason: z.string().trim().min(1, "Sabab majburiy").max(200) }).loose();

function BlockDrawer({ ip, open, onClose }: { ip?: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  return (
    <ResourceFormDrawer
      open={open}
      title="IP ni bloklash"
      width={440}
      onClose={onClose}
      fields={blockFields}
      schema={blockSchema}
      initial={{ ip: ip ?? "", minutes: 1440, reason: "" }}
      submitLabel="Bloklash"
      successMessage="IP bloklandi"
      onSubmit={(v) => blockIp(v as { ip: string; minutes: number; reason: string })}
      onSuccess={() => router.refresh()}
    />
  );
}

export function IncidentsView(p: { rows: IncidentRow[]; meta: ListMeta; error: string | null; canUpdate: boolean }) {
  const [blockFor, setBlockFor] = useState<string | null>(null);
  return (
    <>
      <ResourceListPage<IncidentRow>
        title="Xavfsizlik hodisalari"
        description="Ommaviy formalardagi hujum urinishlari (IDS)."
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={(r) => r.id}
        searchPlaceholder="IP, turi yoki yo'l…  /"
        emptyTitle="Hodisa yo'q"
        columns={[
          { key: "at", header: "Vaqt", sortable: true, cell: (r) => <span title={formatDateTime(r.at)}>{formatRelative(r.at)}</span> },
          { key: "ip", header: "IP", sortable: true, cell: (r) => <code className="text-xs">{r.ip}</code> },
          { key: "kind", header: "Turi", sortable: true, cell: (r) => <Badge tone="red">{KIND[r.kind] ?? r.kind}</Badge> },
          { key: "path", header: "Yo'l / maydon", cell: (r) => <span className="text-xs">{[r.path, r.field].filter(Boolean).join(" · ") || "—"}</span> },
          // Namuna faqat matn sifatida (React escape qiladi), qisqartirilgan
          { key: "sample", header: "Namuna", cell: (r) => <code className="line-clamp-1 max-w-72 text-xs break-all text-[var(--mk-fg-muted)]">{r.sample?.slice(0, 120) ?? "—"}</code> },
          { key: "blocked", header: "", cell: (r) => (r.blocked ? <Badge tone="gray">bloklangan</Badge> : null) },
        ]}
        filters={[
          { key: "kind", label: "Turi", options: Object.entries(KIND).map(([value, label]) => ({ value, label })) },
          { key: "blocked", label: "Bloklangan", options: [{ value: "true", label: "Ha" }, { value: "false", label: "Yo'q" }] },
        ]}
        rowActions={p.canUpdate ? (r) => <Button size="sm" variant="ghost" onClick={() => setBlockFor(r.ip)}>Bloklash</Button> : undefined}
      />
      {p.canUpdate && <BlockDrawer key={blockFor ?? ""} ip={blockFor ?? undefined} open={!!blockFor} onClose={() => setBlockFor(null)} />}
    </>
  );
}

export function BlocksView(p: { rows: BlockRow[]; meta: ListMeta; error: string | null; canUpdate: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  return (
    <>
      <ResourceListPage<BlockRow>
        title="Bloklangan IP manzillar"
        description="Faol bloklar."
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={(r) => r.ip}
        onCreate={p.canUpdate ? () => setAdding(true) : undefined}
        createLabel="Bloklash"
        emptyTitle="Faol blok yo'q"
        columns={[
          { key: "ip", header: "IP", sortable: true, cell: (r) => <code>{r.ip}</code> },
          { key: "reason", header: "Sabab", cell: (r) => r.reason ?? "—" },
          { key: "until", header: "Muddat", sortable: true, cell: (r) => formatDateTime(r.until) },
          { key: "createdAt", header: "Qo'shilgan", sortable: true, cell: (r) => formatRelative(r.createdAt) },
        ]}
        rowActions={p.canUpdate ? (r) => <Button size="sm" variant="ghost" onClick={() => setDel(r.ip)}>Blokdan chiqarish</Button> : undefined}
      />
      {p.canUpdate && <BlockDrawer open={adding} onClose={() => setAdding(false)} />}
      <ConfirmDialog
        open={!!del}
        title="Blokdan chiqarish"
        body={`${del} yana saytga murojaat qila oladi.`}
        confirmLabel="Chiqarish"
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          const ip = del;
          setDel(null);
          if (!ip) return;
          const r = await unblockIp(ip);
          if (r.ok) toast.success("Blokdan chiqarildi");
          else toast.error(r.message);
          router.refresh();
        }}
      />
    </>
  );
}
