"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { ResourceListPage } from "@/components/admin/ResourceListPage";
import { ResourceFormDrawer } from "@/components/admin/ResourceForm";
import { Badge, Button } from "@/components/admin/_temp-ui";
import { PAGE_TEMPLATES } from "@/components/admin/blocks-templates";
import { formatRelative, type ListMeta } from "@/components/admin/types";
import { createPage, deletePage, publishPage } from "../_lib/pages-actions";

export type PageRow = {
  id: string;
  path: string;
  title: string;
  status: "draft" | "published" | "archived";
  sortOrder: number;
  updatedAt: string;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
  version: number;
};

const STATUS: Record<string, { label: string; tone: "gray" | "green" | "blue" | "amber" }> = {
  draft: { label: "Qoralama", tone: "gray" },
  published: { label: "E'lon qilingan", tone: "green" },
  changed: { label: "O'zgarish e'lon qilinmagan", tone: "blue" },
  archived: { label: "Arxiv", tone: "amber" },
};
const statusOf = (r: PageRow) => (r.status === "published" && r.hasUnpublishedChanges ? "changed" : r.status);

/** Saytning asosiy bo'limlari (yo'l prefiksi bo'yicha filtr). */
const SECTIONS = [
  { value: "/pages/about", label: "Universitet" },
  { value: "/pages/admissions", label: "Qabul" },
  { value: "/pages/education", label: "Ta'lim" },
  { value: "/pages/research", label: "Ilmiy faoliyat" },
  { value: "/pages/student-life", label: "Talabalar hayoti" },
  { value: "/pages/international", label: "Xalqaro" },
  { value: "/faculties", label: "Fakultetlar" },
];

const depth = (path: string) => (path === "/" ? 0 : path.split("/").filter(Boolean).length - 1);

export function PagesView(p: { rows: PageRow[]; meta: ListMeta; error: string | null; faculties: boolean; canCreate: boolean; canPublish: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const versions = new Map(p.rows.map((r) => [r.id, r.version]));
  const templates = Object.entries(PAGE_TEMPLATES).map(([value, t]) => ({ value, label: t.label }));
  return (
    <>
      <ResourceListPage<PageRow>
        title={p.faculties ? "Fakultetlar" : "Sahifalar"}
        description={
          p.faculties
            ? "Fakultet sahifalari (/faculties/...). Bosh sahifadagi fakultet suratlari — \"Bosh sahifa\" bo'limida."
            : "Saytning barcha sahifalari. Tahrirlash qoralamada bo'ladi, \"E'lon qilish\" dan keyin saytda ko'rinadi."
        }
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/pages/${r.id}`)}
        onCreate={p.canCreate ? () => setCreating(true) : undefined}
        createLabel="Sahifa"
        searchPlaceholder="Sarlavha yoki yo'l…  /"
        columns={[
          {
            key: "title",
            header: "Sarlavha",
            cell: (r) => (
              <Link href={`/pages/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline" style={{ paddingLeft: depth(r.path) * 14 }}>
                {r.title || "—"}
              </Link>
            ),
          },
          { key: "path", header: "Yo'l", sortable: true, cell: (r) => <code className="text-xs">{r.path}</code> },
          { key: "status", header: "Holat", cell: (r) => <Badge tone={STATUS[statusOf(r)]?.tone}>{STATUS[statusOf(r)]?.label ?? r.status}</Badge> },
          { key: "publishedAt", header: "E'lon qilingan", sortable: true, cell: (r) => (r.publishedAt ? formatRelative(r.publishedAt) : "—") },
          { key: "updatedAt", header: "Tahrirlangan", sortable: true, cell: (r) => formatRelative(r.updatedAt) },
        ]}
        filters={[
          { key: "status", label: "Holat", options: [{ value: "draft", label: "Qoralama" }, { value: "published", label: "E'lon qilingan" }, { value: "archived", label: "Arxiv" }] },
          { key: "prefix", label: "Bo'lim", options: SECTIONS },
        ]}
        bulkActions={[
          ...(p.canPublish
            ? [
                {
                  key: "pub",
                  label: "E'lon qilish",
                  confirm: (n: number) => `${n} ta sahifaning joriy qoralamasi saytga chiqadi.`,
                  run: async (ids: string[]) => {
                    for (const id of ids) {
                      const r = await publishPage(id, { version: versions.get(id) ?? 0 });
                      if (!r.ok) return r;
                    }
                    return { ok: true as const, data: null };
                  },
                },
              ]
            : []),
          ...(p.canDelete
            ? [
                {
                  key: "del",
                  label: "O'chirish",
                  tone: "danger" as const,
                  confirm: (n: number) => `${n} ta sahifa savatga o'tadi (keyin tiklash mumkin).`,
                  run: async (ids: string[]) => {
                    for (const id of ids) {
                      const r = await deletePage(id);
                      if (!r.ok) return r;
                    }
                    return { ok: true as const, data: null };
                  },
                },
              ]
            : []),
        ]}
        rowActions={(r) => (
          <Button size="sm" variant="ghost" onClick={() => router.push(`/pages/${r.id}`)}>
            Tahrirlash
          </Button>
        )}
        emptyTitle="Sahifalar topilmadi"
      />
      <ResourceFormDrawer
        open={creating}
        title="Yangi sahifa"
        width={480}
        onClose={() => setCreating(false)}
        fields={[
          { name: "title", label: "Sarlavha (o'zbekcha)", kind: "text", required: true },
          {
            name: "path",
            label: "Yo'l (URL)",
            kind: "text",
            required: true,
            help: "Masalan: /pages/about/yangi-bolim yoki /faculties/yangi-fakultet. Ruscha va inglizcha versiyalar /ru, /en ostida avtomatik ochiladi.",
          },
          { name: "template", label: "Shablon (ixtiyoriy)", kind: "select", options: [{ value: "", label: "Bo'sh sahifa" }, ...templates] },
        ]}
        schema={z
          .object({
            title: z.string({ error: "Majburiy" }).trim().min(1, "Majburiy").max(500),
            path: z
              .string({ error: "Majburiy" })
              .trim()
              .regex(/^\/(pages|faculties)(\/[a-z0-9_-]+)+$/, "/pages/... yoki /faculties/... bilan boshlansin: kichik lotin harf, raqam, '-', '_'"),
          })
          .loose()}
        initial={{ title: "", path: p.faculties ? "/faculties/" : "/pages/", template: "" }}
        onSubmit={(v) => createPage({ title: String(v.title ?? ""), path: String(v.path ?? ""), template: v.template ? String(v.template) : undefined })}
        onSuccess={(d) => router.push(`/pages/${(d as { id: string }).id}`)}
        successMessage="Sahifa yaratildi"
      />
    </>
  );
}
