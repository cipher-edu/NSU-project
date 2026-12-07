"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CrudScreen, type CrudRow } from "@/components/admin/CrudScreen";
import { Thumb } from "@/components/admin/cells";
import { Badge, Button, toast } from "@/components/admin/_temp-ui";
import { FileDrop } from "@/components/ui";
import type { FieldConfig } from "@/components/admin/ResourceForm";
import { formatDateTime, tr, type ListMeta } from "@/components/admin/types";

type Row = CrudRow & { path: string; kind: string; mime: string | null; bytes: number | null; width: number | null; height: number | null; alt: unknown; credit: string | null; license: string | null; folder: string | null; tags: string[]; createdAt: string };

const MAX = 10 * 1024 * 1024;
const fields: FieldConfig[] = [
  { name: "alt", label: "Alt matn", kind: "i18n", help: "Rasmda nima borligini qisqa yozing (ko'zi ojizlar va SEO uchun)" },
  { name: "folder", label: "Papka", kind: "text", span: 2 },
  { name: "tags", label: "Teglar", kind: "tags", span: 2 },
  { name: "credit", label: "Muallif / kredit", kind: "text", span: 2 },
  { name: "license", label: "Litsenziya", kind: "text", span: 2 },
];
const kb = (n: number | null) => (n == null ? "—" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export function MediaView(p: { rows: Row[]; meta: ListMeta; error: string | null; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  // Fayl yuklash REST orqali (multipart, 10 MB — Server Action limiti 1 MB). Sessiya cookie bilan, same-origin.
  const upload = async (files: File[]) => {
    setProgress({ done: 0, total: files.length });
    let ok = 0;
    for (const f of files) {
      const fd = new FormData();
      fd.set("file", f);
      try {
        const res = await fetch("/api/v1/admin/media", { method: "POST", body: fd, credentials: "same-origin" });
        if (res.ok) ok++;
        else {
          const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
          toast.error(`${f.name}: ${j?.error?.message ?? res.statusText}`);
        }
      } catch {
        toast.error(`${f.name}: tarmoq xatosi`);
      }
      setProgress((s) => (s ? { ...s, done: s.done + 1 } : s));
    }
    setProgress(null);
    if (ok) {
      toast.success(`${ok} ta fayl yuklandi. Alt matnni to'ldirishni unutmang.`);
      router.refresh();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {p.canCreate && (
        <div className="rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] p-3">
          <FileDrop
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif"
            maxSize={MAX}
            disabled={!!progress}
            onFiles={(f) => void upload(f)}
            onReject={(f) => toast.error(`${f.length} ta fayl 10 MB dan katta`)}
            hint="JPEG, PNG, WebP, AVIF · 10 MB gacha · EXIF ma'lumotlari o'chiriladi"
            compact
          />
          {progress && (
            <p className="mt-2 text-xs text-[var(--mk-fg-muted)]" role="status">
              Yuklanmoqda… {progress.done}/{progress.total}
            </p>
          )}
        </div>
      )}
      <CrudScreen<Row>
        resource="media"
        path="/media"
        title="Media kutubxonasi"
        itemName="Fayl"
        {...p}
        canCreate={false}
        columns={[
          { key: "thumb", header: "", width: 48, cell: (r) => <Thumb src={r.path} /> },
          {
            key: "path",
            header: "Fayl",
            cell: (r) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-mono text-xs">{r.path.split("/").pop()}</span>
                <span className="truncate text-xs text-[var(--mk-fg-subtle)]">{tr(r.alt) || <span className="text-[var(--mk-warning-fg)]">alt yo&apos;q</span>}</span>
              </span>
            ),
          },
          { key: "kind", header: "Turi", cell: (r) => <Badge tone="gray">{r.mime ?? r.kind}</Badge> },
          { key: "size", header: "O'lcham", align: "right", cell: (r) => (r.width ? `${r.width}×${r.height}` : "—") },
          { key: "bytes", header: "Hajm", sortable: true, align: "right", cell: (r) => kb(r.bytes) },
          { key: "folder", header: "Papka", cell: (r) => r.folder ?? "—" },
          { key: "createdAt", header: "Yuklangan", sortable: true, cell: (r) => formatDateTime(r.createdAt) },
          {
            key: "copy",
            header: "",
            width: 40,
            cell: (r) => (
              <button
                type="button"
                title="URL nusxalash"
                aria-label={`${r.path} URL nusxalash`}
                className="rounded px-1.5 py-0.5 text-xs text-[var(--mk-fg-muted)] hover:bg-[var(--mk-hover)]"
                onClick={(e) => {
                  e.stopPropagation();
                  void navigator.clipboard.writeText(r.path).then(() => toast.success("URL nusxalandi")).catch(() => toast.error("Nusxalab bo'lmadi"));
                }}
              >
                ⧉
              </button>
            ),
          },
        ]}
        filters={[{ key: "kind", label: "Turi", options: [{ value: "image", label: "Rasm" }, { value: "video", label: "Video" }, { value: "document", label: "Hujjat" }] }]}
        fields={fields}
        newValues={() => ({})}
        toForm={(r) => ({ alt: r.alt ?? { uz: "", ru: "", en: "" }, folder: r.folder, tags: r.tags ?? [], credit: r.credit, license: r.license })}
        toPayload={(v) => ({
          ...v,
          tags: Array.isArray(v.tags) ? (v.tags as string[]).map((t) => t.trim()).filter(Boolean) : [],
          folder: v.folder || null,
          credit: v.credit || null,
          license: v.license || null,
        })}
        rowLabel={(r) => r.path.split("/").pop() ?? r.path}
        toolbarExtra={
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void navigator.clipboard
                .writeText(p.rows.map((r) => r.path).join("\n"))
                .then(() => toast.success("Yo'llar nusxalandi"))
                .catch(() => toast.error("Nusxalab bo'lmadi"))
            }
          >
            Yo&apos;llarni nusxalash
          </Button>
        }
        emptyTitle="Media yo'q"
        emptyDescription="Yuqoridagi maydonga rasmlarni sudrab tashlang."
      />
    </div>
  );
}
