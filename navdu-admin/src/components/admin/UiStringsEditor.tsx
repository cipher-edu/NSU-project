"use client";
/**
 * Interfeys matnlari muharriri (ui_strings): UZ/RU/EN uch ustunda inline tahrir.
 * - Qidiruv (kalit yoki matn), "tarjimasi yo'q" filtri, ixtiyoriy guruhlar ro'yxati.
 * - O'zgargan qatorlar belgilanadi; "Saqlash" faqat o'zgarganlarni yuboradi (har biri o'z versiyasi bilan).
 * - 409: qator sariq, "Yangisini yuklash" — serverdagi qiymat bilan almashtiradi.
 * - Saqlanmagan o'zgarish bo'lsa — sahifadan chiqishda ogohlantirish.
 */
import { useEffect, useMemo, useState } from "react";
import { reloadUiString, saveUiStrings } from "@/app/(admin)/_lib/ui-actions";
import { Badge, Button, EmptyState, cx, inputCls, toast } from "./_temp-ui";
import type { I18n } from "./types";

export type UiRow = { key: string; value: I18n; group: string; version: number };

type State = { value: I18n; orig: I18n; version: number; conflict?: string; error?: string };

const LANGS = ["uz", "ru", "en"] as const;
const PAGE = 60;
const same = (a: I18n, b: I18n) => a.uz === b.uz && a.ru === b.ru && a.en === b.en;
const norm = (v: Partial<I18n> | null | undefined): I18n => ({ uz: v?.uz ?? "", ru: v?.ru ?? "", en: v?.en ?? "" });

export const GROUP_LABEL: Record<string, string> = {
  home: "Bosh sahifa",
  common: "Umumiy",
  footer: "Footer",
  site: "Sayt",
  brand: "Brend",
  form: "Formalar",
  nav: "Navigatsiya",
  header: "Sarlavha (header)",
  news: "Yangiliklar",
  programs: "Ta'lim dasturlari",
  page: "Sahifalar",
  search: "Qidiruv",
};

export function UiStringsEditor({
  rows,
  canEdit,
  path,
  showGroups = false,
  title,
  description,
  initialGroup,
}: {
  rows: UiRow[];
  canEdit: boolean;
  /** revalidatePath uchun */
  path: string;
  /** Chapda guruhlar ro'yxati (Interfeys matnlari ekrani). */
  showGroups?: boolean;
  title?: string;
  description?: string;
  initialGroup?: string;
}) {
  const [state, setState] = useState<Record<string, State>>(() => Object.fromEntries(rows.map((r) => [r.key, { value: norm(r.value), orig: norm(r.value), version: r.version }])));
  const [q, setQ] = useState("");
  const [missing, setMissing] = useState(false);
  const [onlyDirty, setOnlyDirty] = useState(false);
  const [group, setGroup] = useState<string>(initialGroup ?? "");
  const [limit, setLimit] = useState(PAGE);
  const [saving, setSaving] = useState(false);

  // Serverdan yangi qatorlar kelsa (router.refresh) — o'zgartirilmagan qatorlarni yangilash
  useEffect(() => {
    setState((s) => {
      const next = { ...s };
      for (const r of rows) {
        const cur = s[r.key];
        if (!cur || (same(cur.value, cur.orig) && !cur.conflict)) next[r.key] = { value: norm(r.value), orig: norm(r.value), version: r.version };
      }
      return next;
    });
  }, [rows]);

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.group, (m.get(r.group) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);
  const missingByGroup = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const v = state[r.key]?.value ?? norm(r.value);
      if (!v.ru.trim() || !v.en.trim()) m.set(r.group, (m.get(r.group) ?? 0) + 1);
    }
    return m;
  }, [rows, state]);

  const dirtyKeys = useMemo(() => Object.entries(state).filter(([, s]) => !same(s.value, s.orig)).map(([k]) => k), [state]);
  const dirty = dirtyKeys.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      const s = state[r.key];
      if (!s) return false;
      if (group && r.group !== group) return false;
      if (missing && s.value.ru.trim() && s.value.en.trim()) return false;
      if (onlyDirty && same(s.value, s.orig)) return false;
      if (!needle) return true;
      return r.key.toLowerCase().includes(needle) || LANGS.some((l) => s.value[l].toLowerCase().includes(needle));
    });
  }, [rows, state, q, group, missing, onlyDirty]);

  useEffect(() => setLimit(PAGE), [q, group, missing, onlyDirty]);

  const edit = (key: string, lang: (typeof LANGS)[number], v: string) =>
    setState((s) => ({ ...s, [key]: { ...s[key], value: { ...s[key].value, [lang]: v }, error: undefined } }));
  const revert = (key: string) => setState((s) => ({ ...s, [key]: { ...s[key], value: s[key].orig, conflict: undefined, error: undefined } }));

  const save = async () => {
    if (!dirty || saving) return;
    const bad = dirtyKeys.filter((k) => !state[k].value.uz.trim());
    if (bad.length) {
      setState((s) => ({ ...s, ...Object.fromEntries(bad.map((k) => [k, { ...s[k], error: "O'zbekcha matn majburiy" }])) }));
      toast.error(`${bad.length} ta qatorda o'zbekcha matn bo'sh`);
      return;
    }
    setSaving(true);
    let r;
    try {
      r = await saveUiStrings(
        dirtyKeys.map((k) => ({ key: k, value: state[k].value, version: state[k].version })),
        path,
      );
    } catch {
      toast.error("Tarmoq xatosi — matnlar saqlanmadi");
      return;
    } finally {
      setSaving(false);
    }
    if (!r.ok) {
      toast.error(r.message);
      return;
    }
    let ok = 0;
    let conflicts = 0;
    let errors = 0;
    setState((s) => {
      const next = { ...s };
      for (const it of r.data) {
        const cur = next[it.key];
        if (!cur) continue;
        if (it.ok && it.row) {
          ok++;
          next[it.key] = { value: norm(it.row.value), orig: norm(it.row.value), version: it.row.version };
        } else if (it.code === "CONFLICT") {
          conflicts++;
          next[it.key] = { ...cur, conflict: it.message || "Boshqa foydalanuvchi o'zgartirgan" };
        } else {
          errors++;
          next[it.key] = { ...cur, error: it.message || "Saqlanmadi" };
        }
      }
      return next;
    });
    if (ok) toast.success(`${ok} ta matn saqlandi`);
    if (conflicts) toast.error(`${conflicts} ta matnni boshqa foydalanuvchi o'zgartirgan — sariq qatorlarni tekshiring`);
    if (errors) toast.error(`${errors} ta matn saqlanmadi`);
  };

  const reload = async (key: string) => {
    const r = await reloadUiString(key);
    if (!r.ok || !r.data) return toast.error(r.ok ? "Matn topilmadi" : r.message);
    const row = r.data;
    setState((s) => ({ ...s, [key]: { value: norm(row.value), orig: norm(row.value), version: row.version } }));
    toast.info("Serverdagi qiymat yuklandi");
  };

  // ⌘S (faqat o'zgarish bo'lganda va alohida sahifada yoki fokus shu jadval ichida bo'lganda)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        const inside = (document.activeElement as HTMLElement | null)?.closest("[data-ui-strings-editor]");
        if (!inside && !dirty) return;
        if (!inside && path !== "/ui-strings") return;
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const shown = filtered.slice(0, limit);

  const table = (
    <div data-ui-strings-editor className="min-w-0 flex-1 rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] shadow-[var(--mk-shadow-xs)]">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-t-[var(--mk-radius-lg)] border-b border-[var(--mk-line)] bg-[var(--mk-surface)] p-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kalit yoki matn bo'yicha qidirish…" aria-label="Qidirish" className={cx(inputCls, "w-64")} />
        <label className="inline-flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={missing} onChange={(e) => setMissing(e.target.checked)} /> Tarjimasi yo&apos;q
        </label>
        <label className="inline-flex items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={onlyDirty} onChange={(e) => setOnlyDirty(e.target.checked)} /> Faqat o&apos;zgarganlar
        </label>
        <span className="text-xs text-[var(--mk-fg-subtle)] tabular-nums">{filtered.length} ta</span>
        {canEdit && (
          <div className="ml-auto flex items-center gap-2">
            {dirty && <span className="text-xs text-[var(--mk-warning-fg)]">{dirtyKeys.length} ta saqlanmagan</span>}
            {dirty && (
              <Button size="sm" variant="ghost" onClick={() => dirtyKeys.forEach(revert)}>
                Bekor qilish
              </Button>
            )}
            <Button size="sm" variant="primary" disabled={!dirty} loading={saving} onClick={() => void save()} title="Saqlash (⌘S)">
              Saqlash
            </Button>
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Matnlar yo'q" description="Bazada bu guruh uchun interfeys matnlari topilmadi." />
      ) : filtered.length === 0 ? (
        <EmptyState title="Hech narsa topilmadi" description="Qidiruv yoki filtrni o'zgartiring." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-[13px]">
            <thead className="bg-[var(--mk-surface-2)]">
              <tr className="border-b border-[var(--mk-line)] text-left text-xs text-[var(--mk-fg-muted)]">
                <th className="w-[200px] px-3 py-2 font-medium">Kalit</th>
                <th className="px-2 py-2 font-medium">O&apos;zbekcha</th>
                <th className="px-2 py-2 font-medium">Русский</th>
                <th className="px-2 py-2 font-medium">English</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const s = state[r.key];
                const changed = !same(s.value, s.orig);
                return (
                  <tr key={r.key} className={cx("border-b border-[var(--mk-line-subtle)] align-top", s.conflict ? "bg-[var(--mk-warning-soft)]" : changed && "bg-[var(--mk-selected)]")}>
                    <td className="px-3 py-2">
                      <code className="block break-all font-mono text-[11px] text-[var(--mk-fg-muted)]">{r.key}</code>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {changed && <Badge tone="amber">o&apos;zgargan</Badge>}
                        {(!s.value.ru.trim() || !s.value.en.trim()) && <Badge tone="gray">tarjima yo&apos;q</Badge>}
                      </span>
                      {s.conflict && (
                        <span className="mt-1 block text-xs text-[var(--mk-warning-fg)]">
                          {s.conflict}{" "}
                          <button type="button" className="underline" onClick={() => void reload(r.key)}>
                            Yangisini yuklash
                          </button>
                        </span>
                      )}
                      {s.error && <span className="mt-1 block text-xs text-[var(--mk-danger-fg)]">{s.error}</span>}
                      {changed && !s.conflict && (
                        <button type="button" className="mt-1 text-xs text-[var(--mk-fg-subtle)] underline" onClick={() => revert(r.key)}>
                          qaytarish
                        </button>
                      )}
                    </td>
                    {LANGS.map((l) => (
                      <td key={l} className="px-2 py-1.5">
                        <textarea
                          aria-label={`${r.key} — ${l}`}
                          lang={l}
                          rows={Math.min(6, Math.max(1, Math.ceil((s.value[l].length || 1) / 42)))}
                          disabled={!canEdit}
                          value={s.value[l]}
                          onChange={(e) => edit(r.key, l, e.target.value)}
                          className={cx(inputCls, "h-auto min-h-8 resize-y py-1 leading-snug", !s.value[l].trim() && (l === "uz" ? "border-[var(--mk-danger)]" : "border-dashed"))}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length > limit && (
            <div className="p-3 text-center">
              <Button size="sm" onClick={() => setLimit((n) => n + PAGE)}>
                Yana ko&apos;rsatish ({filtered.length - limit} ta qoldi)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <section className="flex flex-col gap-3">
      {(title || description) && (
        <div>
          {title && <h2 className="text-base font-semibold text-[var(--mk-fg)]">{title}</h2>}
          {description && <p className="text-[13px] text-[var(--mk-fg-muted)]">{description}</p>}
        </div>
      )}
      {showGroups ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
          <nav aria-label="Guruhlar" className="flex shrink-0 flex-row flex-wrap gap-1 lg:sticky lg:top-0 lg:w-56 lg:flex-col">
            {[["", rows.length] as [string, number], ...groups].map(([g, n]) => (
              <button
                key={g || "_all"}
                type="button"
                onClick={() => setGroup(g)}
                aria-current={group === g ? "true" : undefined}
                className={cx(
                  "flex items-center justify-between gap-2 rounded-[var(--mk-radius-md)] px-3 py-1.5 text-left text-[13px]",
                  group === g ? "bg-[var(--mk-primary-soft)] font-medium text-[var(--mk-primary-soft-fg)]" : "hover:bg-[var(--mk-hover)]",
                )}
              >
                <span className="truncate">{g ? (GROUP_LABEL[g] ? `${GROUP_LABEL[g]} · ${g}` : g) : "Barcha guruhlar"}</span>
                <span className="flex items-center gap-1 text-xs tabular-nums text-[var(--mk-fg-subtle)]">
                  {g && missingByGroup.get(g) ? <span className="size-1.5 rounded-full bg-[var(--mk-warning)]" title={`${missingByGroup.get(g)} ta tarjima yo'q`} /> : null}
                  {n}
                </span>
              </button>
            ))}
          </nav>
          {table}
        </div>
      ) : (
        table
      )}
    </section>
  );
}
