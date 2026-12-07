"use client";
/**
 * MediaPicker (U2-05): pick an image from the media library or upload one inline.
 * Library listing goes through the `listRecords("media")` Server Action (tenant scope on the server);
 * upload goes through REST `POST /api/v1/admin/media` (multipart, 10 MB; Server Action limit is 1 MB).
 */
import { useCallback, useEffect, useState } from "react";
import { FileDrop } from "@/components/ui";
import { listRecords } from "@/app/(admin)/_lib/crud-actions";
import { Button, Drawer, cx, inputCls, toast } from "./_temp-ui";
import { tr, type I18n } from "./types";

type MediaRow = { id: string; path: string; alt: I18n | null; width: number | null; height: number | null; folder: string | null };
const MAX = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

export async function uploadImage(file: File): Promise<string | null> {
  const fd = new FormData();
  fd.set("file", file);
  try {
    const res = await fetch("/api/v1/admin/media", { method: "POST", body: fd, credentials: "same-origin" });
    const j = (await res.json().catch(() => null)) as { data?: { path?: string }; error?: { message?: string } } | null;
    if (!res.ok || !j?.data?.path) {
      toast.error(`${file.name}: ${j?.error?.message ?? "yuklab bo'lmadi"}`);
      return null;
    }
    return j.data.path;
  } catch {
    toast.error(`${file.name}: tarmoq xatosi`);
    return null;
  }
}

export function MediaPickerDialog({ open, onClose, onPick, multiple }: { open: boolean; onClose: () => void; onPick: (paths: string[]) => void; multiple?: boolean }) {
  const [tab, setTab] = useState<"library" | "upload">("library");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<MediaRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const size = 24;

  const load = useCallback(async () => {
    setRows(null);
    setErr(null);
    const r = await listRecords("media", { page, size, q, sort: "-createdAt", filter: {} });
    if (r.ok) {
      setRows(r.data.data as MediaRow[]);
      setTotal(r.data.meta.total);
    } else setErr(r.message);
  }, [page, q]);

  useEffect(() => {
    if (!open || tab !== "library") return;
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [open, tab, load, q]);
  useEffect(() => {
    if (open) setSel([]);
  }, [open]);

  const toggle = (path: string) => setSel((s) => (multiple ? (s.includes(path) ? s.filter((x) => x !== path) : [...s, path]) : [path]));

  const upload = async (files: File[]) => {
    setBusy(true);
    const out: string[] = [];
    for (const f of multiple ? files : files.slice(0, 1)) {
      const p = await uploadImage(f);
      if (p) out.push(p);
    }
    setBusy(false);
    if (out.length) {
      toast.success(`${out.length} ta surat yuklandi. Alt matnni Media bo'limida to'ldiring.`);
      onPick(out);
      onClose();
    }
  };

  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Surat tanlash"
      width={720}
      footer={
        tab === "library" ? (
          <>
            <Button onClick={onClose}>Orqaga</Button>
            <Button variant="primary" disabled={!sel.length} onClick={() => (onPick(sel), onClose())}>
              {multiple && sel.length > 1 ? `${sel.length} ta suratni tanlash` : "Tanlash"}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="mb-3 flex gap-1 rounded-full bg-[var(--mk-sunken)] p-1 text-[13px]" role="tablist">
        {(
          [
            ["library", "Kutubxonadan"],
            ["upload", "Yuklash"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx("flex-1 rounded-full px-3 py-1.5", tab === k ? "bg-[var(--mk-surface)] font-medium shadow-sm" : "text-[var(--mk-fg-muted)]")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "upload" ? (
        <div className="flex flex-col gap-2">
          <FileDrop multiple={multiple} accept={ACCEPT} maxSize={MAX} disabled={busy} onFiles={(f) => void upload(f)} onReject={(f) => toast.error(`${f.length} ta fayl 10 MB dan katta yoki formati mos emas`)} hint="JPEG, PNG, WebP, AVIF · 10 MB gacha" />
          {busy && (
            <p role="status" className="text-xs text-[var(--mk-fg-muted)]">
              Yuklanmoqda…
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <input
            className={inputCls}
            placeholder="Qidirish (fayl yo'li, papka)…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            aria-label="Media qidirish"
          />
          {err ? (
            <p className="text-[13px] text-[var(--mk-danger-fg)]">
              {err}{" "}
              <button type="button" className="underline" onClick={load}>
                Qayta urinish
              </button>
            </p>
          ) : rows === null ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-[var(--mk-radius-md)] bg-[var(--mk-sunken)]" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--mk-fg-muted)]">
              {q ? "Hech narsa topilmadi." : "Kutubxona bo'sh."}{" "}
              <button type="button" className="text-[var(--mk-link,var(--mk-primary))] underline" onClick={() => setTab("upload")}>
                Surat yuklash
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {rows.map((m) => {
                const on = sel.includes(m.path);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggle(m.path)}
                    onDoubleClick={() => (onPick([m.path]), onClose())}
                    aria-pressed={on}
                    title={m.path}
                    className={cx("group relative aspect-square overflow-hidden rounded-[var(--mk-radius-md)] border bg-[var(--mk-sunken)]", on ? "border-[var(--mk-primary)] ring-2 ring-[var(--mk-primary)]" : "border-[var(--mk-line)]")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.path} alt={tr(m.alt ?? undefined)} loading="lazy" className="size-full object-cover" />
                    {on && <span className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-[var(--mk-primary)] text-[11px] text-white">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between text-xs text-[var(--mk-fg-muted)]">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ← Oldingi
              </Button>
              <span>
                {page} / {pages} · {total} ta
              </span>
              <Button size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Keyingi →
              </Button>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/** Single image field: preview + "Tanlash" (library/upload) + manual URL + remove. */
export function MediaField({ value, onChange, id, invalid, placeholder, disabled }: { value: string | null; onChange: (v: string | null) => void; id?: string; invalid?: boolean; placeholder?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-2">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value} alt="" className="size-12 shrink-0 rounded border border-[var(--mk-line)] object-cover" />
      ) : (
        <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="grid size-12 shrink-0 place-items-center rounded border border-dashed border-[var(--mk-line-strong)] text-[10px] text-[var(--mk-fg-subtle)] hover:border-[var(--mk-primary)]">
          + rasm
        </button>
      )}
      <input id={id} aria-invalid={invalid} disabled={disabled} className={cx(inputCls, "min-w-0")} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} placeholder={placeholder ?? "/img/... yoki tanlang"} />
      <Button size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        Tanlash
      </Button>
      {value && !disabled && (
        <Button size="sm" variant="ghost" aria-label="Suratni olib tashlash" onClick={() => onChange(null)}>
          ✕
        </Button>
      )}
      <MediaPickerDialog open={open} onClose={() => setOpen(false)} onPick={(p) => onChange(p[0] ?? null)} />
    </div>
  );
}

/** Add-images button for gallery lists. */
export function MediaAddButton({ onAdd, disabled, label = "Suratlar qo'shish" }: { onAdd: (paths: string[]) => void; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        + {label}
      </Button>
      <MediaPickerDialog open={open} multiple onClose={() => setOpen(false)} onPick={onAdd} />
    </>
  );
}
