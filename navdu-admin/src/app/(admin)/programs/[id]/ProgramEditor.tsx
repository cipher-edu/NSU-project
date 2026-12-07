"use client";
/**
 * Ta'lim dasturi muharriri: slug, kod, aktiv, tartib + til tablari (name, meta, title, facts jadvali, sections).
 * Saqlanmagan o'zgarish — chiqishda ogohlantirish; 409 — sariq banner + "Yangisini yuklash".
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Switch as UiSwitch } from "@/components/ui";
import { HtmlEditor } from "@/components/admin/ResourceForm";
import { Badge, Button, ConfirmDialog, Field, Panel, cx, inputCls, toast } from "@/components/admin/_temp-ui";
import { PROGRAM_LEVEL_LABEL } from "@/components/admin/status";
import { deleteRecords, saveRecord } from "../../_lib/crud-actions";
import type { ProgramContent, ProgramRow } from "../ProgramsList";

type Lang = "uz" | "ru" | "en";
const LANGS: { id: Lang; label: string }[] = [
  { id: "uz", label: "O'zbekcha" },
  { id: "ru", label: "Русский" },
  { id: "en", label: "English" },
];

type Draft = { slug: string; code: string; isActive: boolean; sortOrder: number; data: Record<Lang, ProgramContent> };

const norm = (c: Partial<ProgramContent> | undefined): ProgramContent => ({
  name: c?.name ?? "",
  meta: c?.meta ?? "",
  title: c?.title ?? "",
  facts: Array.isArray(c?.facts) ? c.facts.map((r) => [String(r?.[0] ?? ""), String(r?.[1] ?? "")]) : [],
  sections: Array.isArray(c?.sections) ? c.sections.map((s) => ({ id: s?.id ?? "", title: s?.title ?? "", html: s?.html ?? "" })) : [],
});
const toDraft = (r: ProgramRow | null): Draft => ({
  slug: r?.slug ?? "",
  code: r?.code ?? "",
  isActive: r?.isActive ?? true,
  sortOrder: r?.sortOrder ?? 0,
  data: { uz: norm(r?.data?.uz), ru: norm(r?.data?.ru), en: norm(r?.data?.en) },
});

function validate(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug)) e.slug = "Faqat kichik lotin harflari, raqam va '-' (masalan matematika)";
  if (!d.code.trim()) e.code = "Kod majburiy (masalan 60540100)";
  if (!d.data.uz.name.trim()) e["uz.name"] = "O'zbekcha nom majburiy";
  for (const l of ["uz", "ru", "en"] as Lang[]) {
    const ids = d.data[l].sections.map((s) => s.id.trim());
    ids.forEach((id, i) => {
      if (!id) e[`${l}.sections.${i}`] = "Bo'lim ID majburiy";
      else if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id)) e[`${l}.sections.${i}`] = "ID: lotin harflari, raqam, '-' yoki '_'";
      else if (ids.indexOf(id) !== i) e[`${l}.sections.${i}`] = "ID takrorlanmoqda";
    });
  }
  return e;
}

export function ProgramEditor({ row, level, canSave, canDelete }: { row: ProgramRow | null; level: "bachelor" | "master"; canSave: boolean; canDelete: boolean }) {
  const router = useRouter();
  const initial = useMemo(() => toDraft(row), [row]);
  const [d, setD] = useState<Draft>(initial);
  const [base, setBase] = useState(() => JSON.stringify(initial));
  const [version, setVersion] = useState(row?.version ?? 0);
  const [lang, setLang] = useState<Lang>("uz");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);
  const [forceReload, setForceReload] = useState(false);
  const [askLeave, setAskLeave] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const dirty = JSON.stringify(d) !== base;

  // Serverdan yangi versiya kelsa (refresh) — lokal o'zgarish bo'lmasa yoki majburiy qayta yuklashda almashtirish
  useEffect(() => {
    if (dirty && !forceReload) return;
    setD(initial);
    setBase(JSON.stringify(initial));
    setVersion(row?.version ?? 0);
    setConflict(null);
    setForceReload(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat server props yoki forceReload o'zgarganda
  }, [initial, row?.version, forceReload]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const c = d.data[lang];
  const setC = (patch: Partial<ProgramContent>) => setD((x) => ({ ...x, data: { ...x.data, [lang]: { ...x.data[lang], ...patch } } }));

  const save = useCallback(async () => {
    if (!canSave || saving) return;
    const e = validate(d);
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      const l = first.split(".")[0];
      if (l === "uz" || l === "ru" || l === "en") setLang(l);
      return toast.error(e[first]);
    }
    setSaving(true);
    setConflict(null);
    const payload = {
      level,
      slug: d.slug.trim(),
      code: d.code.trim(),
      isActive: d.isActive,
      sortOrder: d.sortOrder,
      data: Object.fromEntries((["uz", "ru", "en"] as Lang[]).map((l) => [l, { ...d.data[l], facts: d.data[l].facts.filter((r) => r[0].trim() || r[1].trim()) }])),
    };
    const r = await saveRecord("programs", row?.id ?? null, row ? { ...payload, version } : payload, "/programs");
    setSaving(false);
    if (r.ok) {
      toast.success("Saqlandi");
      const saved = r.data as { id?: string; version?: number } | null;
      setBase(JSON.stringify(d));
      if (saved?.version) setVersion(saved.version);
      if (!row && saved?.id) router.replace(`/programs/${saved.id}`);
      else router.refresh();
    } else if (r.code === "CONFLICT") setConflict(r.message || "Dasturni boshqa foydalanuvchi o'zgartirgan.");
    else if (r.code === "VALIDATION" && r.fields) {
      setErrors(r.fields);
      toast.error(r.message);
    } else toast.error(r.message);
  }, [canSave, saving, d, level, row, version, router]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save]);

  const back = `/programs?tab=${level}`;
  const leave = (href: string) => (dirty ? setAskLeave(href) : router.push(href));

  /** UZ tuzilmasini (facts qatorlari, bo'limlar ID'lari) joriy tilga nusxalash — matnlar bo'sh, mavjudlari saqlanadi. */
  const copyStructure = () => {
    const uz = d.data.uz;
    setC({
      facts: uz.facts.map((_, i) => [c.facts[i]?.[0] ?? "", c.facts[i]?.[1] ?? ""]),
      sections: uz.sections.map((s, i) => {
        const cur = c.sections.find((x) => x.id === s.id) ?? c.sections[i];
        return { id: s.id, title: cur?.title ?? "", html: cur?.html ?? "" };
      }),
    });
    toast.info("UZ tuzilmasi nusxalandi — matnlarni tarjima qiling");
  };

  const err = (k: string) => errors[k];
  const langDot = (l: Lang) => (d.data[l].name.trim() ? "bg-[var(--mk-success)]" : l === "uz" ? "bg-[var(--mk-danger)]" : "bg-[var(--mk-line-strong)]");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <button type="button" onClick={() => leave(back)} className="text-xs text-[var(--mk-link)] hover:underline">
            ← {PROGRAM_LEVEL_LABEL[level]} dasturlari
          </button>
          <h1 className="truncate text-lg font-semibold">{row ? d.data.uz.name || d.slug : "Yangi dastur"}</h1>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <Badge tone="amber">Saqlanmagan</Badge>}
          {canDelete && (
            <Button variant="ghost" onClick={() => setAskDelete(true)}>
              O&apos;chirish
            </Button>
          )}
          {canSave && (
            <Button variant="primary" loading={saving} disabled={!dirty && !!row} onClick={() => void save()} title="Saqlash (⌘S)">
              Saqlash
            </Button>
          )}
        </div>
      </div>

      {conflict && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] p-3 text-[13px] text-[var(--mk-warning-fg)]">
          <p className="font-medium">Ziddiyat: {conflict}</p>
          <p className="mt-0.5">O&apos;zgarishlaringiz saqlanmadi. Yangi versiyani yuklab, qayta kiriting.</p>
          <Button
            size="sm"
            className="mt-2"
            onClick={() => {
              setForceReload(true);
              router.refresh();
            }}
          >
            Yangisini yuklash
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <fieldset disabled={!canSave}>
          <Panel title="Asosiy">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Slug (saytdagi manzil)" htmlFor="p-slug" required error={err("slug")} help={`/pages/education/${level === "master" ? "master" : "bachelor"}/${d.slug || "…"}`}>
                <input id="p-slug" aria-invalid={!!err("slug")} className={cx(inputCls, "font-mono")} value={d.slug} onChange={(e) => setD({ ...d, slug: e.target.value.toLowerCase() })} />
              </Field>
              <Field label="Kod" htmlFor="p-code" required error={err("code")}>
                <input id="p-code" aria-invalid={!!err("code")} className={cx(inputCls, "font-mono")} value={d.code} onChange={(e) => setD({ ...d, code: e.target.value })} />
              </Field>
              <Field label="Tartib (sortOrder)" htmlFor="p-sort">
                <input id="p-sort" inputMode="numeric" className={cx(inputCls, "text-right tabular-nums")} value={String(d.sortOrder)} onChange={(e) => setD({ ...d, sortOrder: Number(e.target.value.replace(/[^\d-]/g, "")) || 0 })} />
              </Field>
              <div className="flex items-end pb-1">
                <UiSwitch checked={d.isActive} onCheckedChange={(v) => setD({ ...d, isActive: v })} label="Aktiv (saytda ko'rinadi)" />
              </div>
            </div>
          </Panel>
        </fieldset>

        <Panel
          title={
            <span role="tablist" aria-label="Til" className="inline-flex rounded-full border border-[var(--mk-line)] bg-[var(--mk-sunken)] p-0.5">
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="tab"
                  aria-selected={lang === l.id}
                  onClick={() => setLang(l.id)}
                  className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium", lang === l.id ? "bg-[var(--mk-surface)] shadow-[var(--mk-shadow-xs)]" : "text-[var(--mk-fg-muted)]")}
                >
                  {l.label}
                  <span className={cx("size-1.5 rounded-full", langDot(l.id))} />
                </button>
              ))}
            </span>
          }
          action={
            lang !== "uz" && canSave ? (
              <Button size="sm" variant="ghost" onClick={copyStructure} title="Fakt qatorlari va bo'limlar ID'larini UZ dan olish">
                UZ dan tuzilmani nusxalash
              </Button>
            ) : null
          }
        >
          <div className="flex flex-col gap-4" lang={lang}>
            {lang !== "uz" && !c.name && <p className="text-xs text-[var(--mk-warning-fg)]">Bu tilda tarjima yo&apos;q — saytda o&apos;zbekcha matn ko&apos;rsatiladi.</p>}
            <fieldset disabled={!canSave} className="flex flex-col gap-4">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Nomi" htmlFor="p-name" required={lang === "uz"} error={err(`${lang}.name`)}>
                  <input id="p-name" aria-invalid={!!err(`${lang}.name`)} className={inputCls} value={c.name} onChange={(e) => setC({ name: e.target.value })} />
                </Field>
                <Field label="Meta (qisqa ma'lumot qatori)" htmlFor="p-meta" help="Masalan: 4 yil · kunduzgi">
                  <input id="p-meta" className={inputCls} value={c.meta} onChange={(e) => setC({ meta: e.target.value })} />
                </Field>
              </div>
              <Field label="Sahifa sarlavhasi" htmlFor="p-title">
                <input id="p-title" className={inputCls} value={c.title} onChange={(e) => setC({ title: e.target.value })} />
              </Field>

              <FactsEditor facts={c.facts} onChange={(facts) => setC({ facts })} />
            </fieldset>

            <SectionsEditor lang={lang} sections={c.sections} errors={errors} readOnly={!canSave} onChange={(sections) => setC({ sections })} />
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={!!askLeave}
        title="O'zgarishlar saqlanmagan"
        body="Chiqsangiz, kiritilgan o'zgarishlar yo'qoladi."
        confirmLabel="Chiqish"
        tone="danger"
        onCancel={() => setAskLeave(null)}
        onConfirm={() => {
          const h = askLeave;
          setAskLeave(null);
          setBase(JSON.stringify(d));
          if (h) router.push(h);
        }}
      />
      <ConfirmDialog
        open={askDelete}
        title="Dasturni o'chirish"
        body={`"${d.data.uz.name || d.slug}" savatga o'tkaziladi va saytdan yo'qoladi.`}
        confirmLabel="O'chirish"
        tone="danger"
        onCancel={() => setAskDelete(false)}
        onConfirm={async () => {
          setAskDelete(false);
          if (!row) return;
          const r = await deleteRecords("programs", [row.id], "/programs");
          if (r.ok) {
            toast.success("O'chirildi (savatda)");
            setBase(JSON.stringify(d));
            router.push(back);
          } else toast.error(r.message);
        }}
      />
    </div>
  );
}

function FactsEditor({ facts, onChange }: { facts: string[][]; onChange: (f: string[][]) => void }) {
  const set = (i: number, j: number, v: string) => onChange(facts.map((r, x) => (x === i ? (j === 0 ? [v, r[1] ?? ""] : [r[0] ?? "", v]) : r)));
  const move = (i: number, dlt: number) => {
    const j = i + dlt;
    if (j < 0 || j >= facts.length) return;
    const n = [...facts];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium">Faktlar jadvali</span>
        <span className="text-xs text-[var(--mk-fg-subtle)]">{facts.length} qator</span>
      </div>
      <div className="overflow-x-auto rounded-[var(--mk-radius-md)] border border-[var(--mk-line)]">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead className="bg-[var(--mk-surface-2)] text-left text-xs text-[var(--mk-fg-muted)]">
            <tr>
              <th className="w-[38%] px-2 py-1.5 font-medium">Nomi</th>
              <th className="px-2 py-1.5 font-medium">Qiymati</th>
              <th className="w-24" />
            </tr>
          </thead>
          <tbody>
            {facts.map((r, i) => (
              <tr key={i} className="border-t border-[var(--mk-line-subtle)]">
                <td className="p-1">
                  <input aria-label={`Fakt ${i + 1} nomi`} className={inputCls} value={r[0] ?? ""} onChange={(e) => set(i, 0, e.target.value)} />
                </td>
                <td className="p-1">
                  <input aria-label={`Fakt ${i + 1} qiymati`} className={inputCls} value={r[1] ?? ""} onChange={(e) => set(i, 1, e.target.value)} />
                </td>
                <td className="p-1 text-right whitespace-nowrap">
                  <Button size="sm" variant="ghost" aria-label="Yuqoriga" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Pastga" disabled={i === facts.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="O'chirish" onClick={() => onChange(facts.filter((_, x) => x !== i))}>
                    ✕
                  </Button>
                </td>
              </tr>
            ))}
            {facts.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-center text-xs text-[var(--mk-fg-subtle)]">
                  Qator yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Button size="sm" variant="ghost" className="w-fit" onClick={() => onChange([...facts, ["", ""]])}>
        + Qator qo&apos;shish
      </Button>
    </div>
  );
}

function SectionsEditor({ lang, sections, errors, readOnly, onChange }: { lang: Lang; sections: ProgramContent["sections"]; errors: Record<string, string>; readOnly?: boolean; onChange: (s: ProgramContent["sections"]) => void }) {
  const [open, setOpen] = useState<number | null>(sections.length ? 0 : null);
  const set = (i: number, patch: Partial<ProgramContent["sections"][number]>) => onChange(sections.map((s, x) => (x === i ? { ...s, ...patch } : s)));
  const move = (i: number, dlt: number) => {
    const j = i + dlt;
    if (j < 0 || j >= sections.length) return;
    const n = [...sections];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
    setOpen(j);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium">Bo&apos;limlar</span>
        <span className="text-xs text-[var(--mk-fg-subtle)]">{sections.length} ta</span>
      </div>
      {sections.map((s, i) => {
        const e = errors[`${lang}.sections.${i}`];
        const isOpen = open === i;
        return (
          <div key={i} className={cx("rounded-[var(--mk-radius-md)] border bg-[var(--mk-surface-2)]", e ? "border-[var(--mk-danger)]" : "border-[var(--mk-line)]")}>
            <div className="flex items-center gap-1 px-2 py-1.5">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px]" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}>
                <span className="text-[var(--mk-fg-subtle)]">{isOpen ? "▾" : "▸"}</span>
                <span className="truncate font-medium">{s.title || "(sarlavhasiz)"}</span>
                <code className="font-mono text-[11px] text-[var(--mk-fg-subtle)]">#{s.id || "?"}</code>
              </button>
              {!readOnly && (
                <>
                  <Button size="sm" variant="ghost" aria-label="Yuqoriga" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="Pastga" disabled={i === sections.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </Button>
                  <Button size="sm" variant="ghost" aria-label="O'chirish" onClick={() => onChange(sections.filter((_, x) => x !== i))}>
                    ✕
                  </Button>
                </>
              )}
            </div>
            {isOpen && (
              <div className="grid gap-2 border-t border-[var(--mk-line)] p-2 md:grid-cols-[200px_minmax(0,1fr)]">
                <Field label="ID (yakor)" htmlFor={`s-id-${i}`} error={e}>
                  <input id={`s-id-${i}`} disabled={readOnly} aria-invalid={!!e} className={cx(inputCls, "font-mono")} value={s.id} onChange={(ev) => set(i, { id: ev.target.value })} />
                </Field>
                <Field label="Sarlavha" htmlFor={`s-title-${i}`}>
                  <input id={`s-title-${i}`} disabled={readOnly} className={inputCls} value={s.title} onChange={(ev) => set(i, { title: ev.target.value })} />
                </Field>
                <div className="md:col-span-2">
                  <Field label="Matn (HTML)" htmlFor={`s-html-${i}`}>
                    <HtmlEditor key={`${lang}:${i}`} common={{ id: `s-html-${i}`, name: `sections.${i}.html`, "aria-invalid": false, disabled: readOnly }} lang={lang} value={s.html} onChange={(v) => set(i, { html: v })} />
                  </Field>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {!readOnly && (
        <Button
          size="sm"
          variant="ghost"
          className="w-fit"
          onClick={() => {
            onChange([...sections, { id: `bolim-${sections.length + 1}`, title: "", html: "" }]);
            setOpen(sections.length);
          }}
        >
          + Bo&apos;lim qo&apos;shish
        </Button>
      )}
    </div>
  );
}
