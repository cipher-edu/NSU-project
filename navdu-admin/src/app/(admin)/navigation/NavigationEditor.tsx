"use client";
/**
 * Menyu daraxti muharriri (3 daraja): qo'shish/o'chirish/tahrirlash, yuqori/past/ichkariga/tashqariga ko'chirish.
 * Barcha o'zgarishlar lokal; bitta "Saqlash" butun daraxtni saveNavTree orqali yuboradi.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { I18nField, Switch as UiSwitch } from "@/components/ui";
import { MediaField } from "@/components/admin/MediaPicker";
import { Badge, Button, ConfirmDialog, EmptyState, Field, cx, inputCls, toast } from "@/components/admin/_temp-ui";
import type { I18n } from "@/components/admin/types";
import { saveNavTree } from "../_lib/navigation-actions";
import type { NavNode, NavTreeInput } from "../_lib/svc";


type Item = {
  _k: string;
  id?: string;
  key?: string;
  version?: number;
  label: I18n;
  description: I18n;
  href: string;
  external: boolean;
  photo: string | null;
  isActive: boolean;
  children: Item[];
};

let seq = 0;
const uid = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;
const i18n = (v: Partial<I18n> | null | undefined): I18n => ({ uz: v?.uz ?? "", ru: v?.ru ?? "", en: v?.en ?? "" });

function fromNodes(nodes: NavNode[]): Item[] {
  return [...nodes]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((n) => ({
      _k: n.id,
      id: n.id,
      key: n.key,
      version: n.version,
      label: i18n(n.label),
      description: i18n(n.description),
      href: n.href ?? "",
      external: !!n.external,
      photo: n.photo ?? null,
      isActive: n.isActive !== false,
      children: fromNodes(n.children ?? []),
    }));
}

function toInput(items: Item[]): NavTreeInput[] {
  return items.map((it) => {
    const desc = i18n(it.description);
    return {
      ...(it.id ? { id: it.id, key: it.key } : {}),
      label: { uz: it.label.uz.trim(), ru: it.label.ru.trim(), en: it.label.en.trim() },
      description: desc.uz || desc.ru || desc.en ? desc : null,
      href: it.href.trim() || null,
      external: it.external,
      photo: it.photo || null,
      isActive: it.isActive,
      children: toInput(it.children),
    };
  });
}

/* ---- daraxt yordamchilari (o'zgarmas) ---- */

type Path = number[];
const depthOf = (it: Item): number => 1 + Math.max(0, ...it.children.map(depthOf));

function getAt(items: Item[], path: Path): Item {
  let cur: Item = { children: items } as Item;
  for (const i of path) cur = cur.children[i];
  return cur;
}
function siblingsOf(items: Item[], path: Path): Item[] {
  return path.length === 1 ? items : getAt(items, path.slice(0, -1)).children;
}
/** Ro'yxatni yangilash: path bo'yicha ota-ro'yxatni fn bilan almashtiradi. */
function updateList(items: Item[], parentPath: Path, fn: (list: Item[]) => Item[]): Item[] {
  if (parentPath.length === 0) return fn(items);
  const [h, ...rest] = parentPath;
  return items.map((it, i) => (i === h ? { ...it, children: updateList(it.children, rest, fn) } : it));
}
function findPath(items: Item[], k: string, base: Path = []): Path | null {
  for (let i = 0; i < items.length; i++) {
    if (items[i]._k === k) return [...base, i];
    const p = findPath(items[i].children, k, [...base, i]);
    if (p) return p;
  }
  return null;
}
function countAll(items: Item[]): number {
  return items.reduce((n, it) => n + 1 + countAll(it.children), 0);
}
function validate(items: Item[], MAX_DEPTH: number, depth = 1, out: Record<string, string> = {}): Record<string, string> {
  for (const it of items) {
    if (!it.label.uz.trim()) out[it._k] = "O'zbekcha nom majburiy";
    else if (it.href.trim() && !/^(\/|https?:\/\/|mailto:|tel:|#)/.test(it.href.trim())) out[it._k] = "Havola /, https://, mailto: yoki tel: bilan boshlansin";
    else if (it.external && !/^https?:\/\//.test(it.href.trim())) out[it._k] = "Tashqi havola https:// bilan boshlansin";
    if (depth >= MAX_DEPTH && it.children.length) out[it._k] = `Ko'pi bilan ${MAX_DEPTH} daraja`;
    validate(it.children, MAX_DEPTH, depth + 1, out);
  }
  return out;
}

export function NavigationEditor({ nodes, stamp: serverStamp, canEdit, maxDepth: MAX_DEPTH = 3 }: { nodes: NavNode[]; stamp: string; canEdit: boolean; maxDepth?: number }) {
  const router = useRouter();
  const initial = useMemo(() => fromNodes(nodes), [nodes]);
  const [items, setItems] = useState<Item[]>(initial);
  const [base, setBase] = useState(() => JSON.stringify(toInput(initial)));
  const [sel, setSel] = useState<string | null>(initial[0]?._k ?? null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [forceReload, setForceReload] = useState(false);
  const [stamp, setStamp] = useState(serverStamp);

  // Server yangi daraxt yuborsa (refresh) va lokal o'zgarish bo'lmasa — almashtirish
  const dirty = JSON.stringify(toInput(items)) !== base;
  useEffect(() => {
    if (dirty && !forceReload) return;
    setForceReload(false);
    setStamp(serverStamp);
    setItems(initial);
    setBase(JSON.stringify(toInput(initial)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat server ma'lumoti o'zgarganda
  }, [initial]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const selPath = sel ? findPath(items, sel) : null;
  const selected = selPath ? getAt(items, selPath) : null;

  const patch = (k: string, p: Partial<Item>) => {
    const path = findPath(items, k);
    if (!path) return;
    setItems((cur) => updateList(cur, path.slice(0, -1), (list) => list.map((x, i) => (i === path[path.length - 1] ? { ...x, ...p } : x))));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: "" }));
  };

  const blank = (): Item => ({ _k: uid(), label: { uz: "Yangi band", ru: "", en: "" }, description: i18n(null), href: "", external: false, photo: null, isActive: true, children: [] });

  const addRoot = () => {
    const it = blank();
    setItems((cur) => [...cur, it]);
    setSel(it._k);
  };
  const addChild = (k: string) => {
    const path = findPath(items, k);
    if (!path) return;
    if (path.length >= MAX_DEPTH) return toast.error(`Ko'pi bilan ${MAX_DEPTH} daraja`);
    const it = blank();
    setItems((cur) => updateList(cur, path.slice(0, -1), (list) => list.map((x, i) => (i === path[path.length - 1] ? { ...x, children: [...x.children, it] } : x))));
    setCollapsed((c) => {
      const n = new Set(c);
      n.delete(k);
      return n;
    });
    setSel(it._k);
  };
  const remove = (k: string) => {
    const path = findPath(items, k);
    if (!path) return;
    setItems((cur) => updateList(cur, path.slice(0, -1), (list) => list.filter((_, i) => i !== path[path.length - 1])));
    if (sel === k) setSel(null);
  };
  const move = (k: string, d: -1 | 1) => {
    const path = findPath(items, k);
    if (!path) return;
    const i = path[path.length - 1];
    const sibs = siblingsOf(items, path);
    const j = i + d;
    if (j < 0 || j >= sibs.length) return;
    setItems((cur) =>
      updateList(cur, path.slice(0, -1), (list) => {
        const n = [...list];
        [n[i], n[j]] = [n[j], n[i]];
        return n;
      }),
    );
  };
  /** Ichkariga: oldingi qo'shnining oxirgi bolasi bo'ladi. */
  const indent = (k: string) => {
    const path = findPath(items, k);
    if (!path) return;
    const i = path[path.length - 1];
    if (i === 0) return;
    const node = getAt(items, path);
    if (path.length + depthOf(node) > MAX_DEPTH) return toast.error(`Ko'pi bilan ${MAX_DEPTH} daraja — avval ichki bandlarni ko'chiring`);
    const prevKey = siblingsOf(items, path)[i - 1]._k;
    setItems((cur) =>
      updateList(cur, path.slice(0, -1), (list) => list.filter((_, x) => x !== i).map((x) => (x._k === prevKey ? { ...x, children: [...x.children, node] } : x))),
    );
    setCollapsed((c) => {
      const n = new Set(c);
      n.delete(prevKey);
      return n;
    });
  };
  /** Tashqariga: otasidan keyingi qo'shni bo'ladi. */
  const outdent = (k: string) => {
    const path = findPath(items, k);
    if (!path || path.length < 2) return;
    const node = getAt(items, path);
    const parentPath = path.slice(0, -1);
    const pIdx = parentPath[parentPath.length - 1];
    setItems((cur) => {
      const removed = updateList(cur, parentPath.slice(0, -1), (list) => list.map((x, idx) => (idx === pIdx ? { ...x, children: x.children.filter((c) => c._k !== k) } : x)));
      return updateList(removed, parentPath.slice(0, -1), (list) => [...list.slice(0, pIdx + 1), node, ...list.slice(pIdx + 1)]);
    });
  };

  const reset = useCallback(() => {
    setItems(initial);
    setErrors({});
    setConflict(null);
  }, [initial]);

  const save = useCallback(async () => {
    if (!dirty || saving) return;
    const errs = validate(items, MAX_DEPTH);
    setErrors(errs);
    const bad = Object.keys(errs).find((k) => errs[k]);
    if (bad) {
      setSel(bad);
      return toast.error("Xatolarni tuzating (qizil belgilangan bandlar)");
    }
    setSaving(true);
    setConflict(null);
    const r = await saveNavTree(toInput(items), stamp);
    setSaving(false);
    if (r.ok) {
      const next = fromNodes(r.data.items);
      setStamp(r.data.stamp);
      const selPathNow = sel ? findPath(items, sel) : null;
      setItems(next);
      setBase(JSON.stringify(toInput(next)));
      if (selPathNow) {
        try {
          setSel(getAt(next, selPathNow)?._k ?? null);
        } catch {
          setSel(null);
        }
      }
      toast.success("Menyu saqlandi");
      router.refresh();
    } else if (r.code === "CONFLICT") {
      setConflict(r.message || "Menyuni boshqa foydalanuvchi o'zgartirgan.");
    } else toast.error(r.message);
  }, [dirty, saving, items, sel, router, stamp, MAX_DEPTH]);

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

  const needle = q.trim().toLowerCase();
  const matches = (it: Item): boolean => !needle || [it.label.uz, it.label.ru, it.label.en, it.href].some((x) => x.toLowerCase().includes(needle)) || it.children.some(matches);

  const renderRows = (list: Item[], depth: number): React.ReactNode =>
    list.filter(matches).map((it) => {
      const path = findPath(items, it._k)!;
      const i = path[path.length - 1];
      const sibs = siblingsOf(items, path);
      const isOpen = !collapsed.has(it._k) || !!needle;
      const err = errors[it._k];
      return (
        <li key={it._k}>
          <div
            className={cx(
              "group flex items-center gap-1 rounded-[var(--mk-radius-md)] py-1 pr-1 text-[13px]",
              sel === it._k ? "bg-[var(--mk-primary-soft)]" : "hover:bg-[var(--mk-hover)]",
              err && "ring-1 ring-[var(--mk-danger)]",
            )}
            style={{ paddingLeft: 4 + (depth - 1) * 20 }}
          >
            <button
              type="button"
              aria-label={isOpen ? "Yig'ish" : "Yoyish"}
              className={cx("grid size-6 place-items-center rounded text-[var(--mk-fg-subtle)]", !it.children.length && "invisible")}
              onClick={() =>
                setCollapsed((c) => {
                  const n = new Set(c);
                  if (n.has(it._k)) n.delete(it._k);
                  else n.add(it._k);
                  return n;
                })
              }
            >
              {isOpen ? "▾" : "▸"}
            </button>
            <button type="button" onClick={() => setSel(it._k)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
              <span className={cx("truncate font-medium", !it.isActive && "text-[var(--mk-fg-subtle)] line-through")}>{it.label.uz || "(nomsiz)"}</span>
              {it.href && <span className="hidden truncate font-mono text-[11px] text-[var(--mk-fg-subtle)] md:inline">{it.href}</span>}
              {it.external && <Badge tone="violet">tashqi</Badge>}
              {!it.id && <Badge tone="teal">yangi</Badge>}
              {(!it.label.ru || !it.label.en) && <span className="size-1.5 shrink-0 rounded-full bg-[var(--mk-warning)]" title="Tarjima yo'q" />}
            </button>
            {canEdit && (
              <span className="flex shrink-0 items-center opacity-60 group-hover:opacity-100">
                <IconBtn label="Yuqoriga" disabled={i === 0} onClick={() => move(it._k, -1)}>↑</IconBtn>
                <IconBtn label="Pastga" disabled={i === sibs.length - 1} onClick={() => move(it._k, 1)}>↓</IconBtn>
                <IconBtn label="Ichkariga (oldingi bandning ichiga)" disabled={i === 0 || path.length + depthOf(it) > MAX_DEPTH} onClick={() => indent(it._k)}>→</IconBtn>
                <IconBtn label="Tashqariga" disabled={path.length < 2} onClick={() => outdent(it._k)}>←</IconBtn>
                <IconBtn label="Ichki band qo'shish" disabled={path.length >= MAX_DEPTH} onClick={() => addChild(it._k)}>＋</IconBtn>
                <IconBtn label="O'chirish" onClick={() => (it.children.length ? setConfirmDel(it._k) : remove(it._k))}>✕</IconBtn>
              </span>
            )}
          </div>
          {it.children.length > 0 && isOpen && <ul>{renderRows(it.children, depth + 1)}</ul>}
        </li>
      );
    });

  const tooDeep = (function count(list: Item[], depth: number): number {
    return list.reduce((n, it) => n + (depth > MAX_DEPTH ? 1 : 0) + count(it.children, depth + 1), 0);
  })(items, 1);

  const delItem = confirmDel ? (() => {
    const p = findPath(items, confirmDel);
    return p ? getAt(items, p) : null;
  })() : null;

  return (
    <div className="flex flex-col gap-3">
      {conflict && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] p-3 text-[13px] text-[var(--mk-warning-fg)]">
          <p className="font-medium">Ziddiyat: {conflict}</p>
          <p className="mt-0.5">O&apos;zgarishlaringiz saqlanmadi. Yangi versiyani yuklab, qayta kiriting.</p>
          <Button
            size="sm"
            className="mt-2"
            onClick={() => {
              setConflict(null);
              setErrors({});
              setForceReload(true);
              router.refresh();
            }}
          >
            Yangisini yuklash
          </Button>
        </div>
      )}
      {tooDeep > 0 && (
        <div role="status" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] p-3 text-[13px] text-[var(--mk-warning-fg)]">
          {tooDeep} ta band {MAX_DEPTH}-darajadan chuqurroq joylashgan. Saqlash uchun ularni &quot;←&quot; (tashqariga) tugmasi bilan yuqoriroq darajaga ko&apos;chiring.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] p-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Band qidirish…" aria-label="Band qidirish" className={cx(inputCls, "w-56")} />
        <span className="text-xs text-[var(--mk-fg-subtle)] tabular-nums">{countAll(items)} ta band</span>
        <Button size="sm" variant="ghost" onClick={() => setCollapsed(new Set(items.map((x) => x._k)))}>
          Hammasini yig&apos;ish
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setCollapsed(new Set())}>
          Hammasini yoyish
        </Button>
        {canEdit && (
          <div className="ml-auto flex items-center gap-2">
            {dirty && <span className="text-xs text-[var(--mk-warning-fg)]">Saqlanmagan o&apos;zgarishlar bor</span>}
            {dirty && (
              <Button size="sm" variant="ghost" onClick={reset}>
                Bekor qilish
              </Button>
            )}
            <Button size="sm" onClick={addRoot}>
              + Bo&apos;lim
            </Button>
            <Button size="sm" variant="primary" disabled={!dirty} loading={saving} onClick={() => void save()} title="Saqlash (⌘S)">
              Saqlash
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] p-2">
          {items.length === 0 ? (
            <EmptyState title="Menyu bo'sh" description="Birinchi bo'limni qo'shing." action={canEdit && <Button variant="primary" onClick={addRoot}>+ Bo&apos;lim</Button>} />
          ) : (
            <ul role="tree" aria-label="Menyu daraxti">
              {renderRows(items, 1)}
            </ul>
          )}
        </div>

        <div className="rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] p-4 lg:sticky lg:top-0 lg:self-start">
          {!selected || !selPath ? (
            <p className="text-[13px] text-[var(--mk-fg-muted)]">Tahrirlash uchun chapdan bandni tanlang.</p>
          ) : (
            <div className="flex flex-col gap-3" key={selected._k}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold">
                  {selPath.length === 1 ? "Bo'lim" : selPath.length === 2 ? "Ichki band" : `${selPath.length}-daraja band`}
                  {selected.key && <code className="ml-2 font-mono text-[11px] font-normal text-[var(--mk-fg-subtle)]">{selected.key}</code>}
                </h2>
              </div>
              {errors[selected._k] && <p className="text-xs text-[var(--mk-danger-fg)]">{errors[selected._k]}</p>}
              <fieldset disabled={!canEdit} className="flex flex-col gap-3">
                <I18nField label="Nomi" value={selected.label} onChange={(v) => patch(selected._k, { label: v })} maxLength={120} />
                <I18nField label="Tavsif" value={selected.description} onChange={(v) => patch(selected._k, { description: v })} required={false} multiline rows={2} maxLength={300} hint="Mega-menyuda nom ostida ko'rinadi (ixtiyoriy)" />
                <Field label="Havola" htmlFor="nav-href" help={selected.children.length ? "Ichki bandlari bor bo'lim uchun ixtiyoriy" : "Masalan /pages/about yoki https://…"}>
                  <input id="nav-href" className={cx(inputCls, "font-mono")} value={selected.href} onChange={(e) => patch(selected._k, { href: e.target.value })} placeholder="/pages/…" />
                </Field>
                <UiSwitch checked={selected.external} onCheckedChange={(v) => patch(selected._k, { external: v })} label="Tashqi havola (yangi oynada ochiladi)" />
                <UiSwitch checked={selected.isActive} onCheckedChange={(v) => patch(selected._k, { isActive: v })} label="Aktiv (saytda ko'rinadi)" />
                <Field label="Surat (ixtiyoriy)" htmlFor="nav-photo">
                  <MediaField id="nav-photo" value={selected.photo} onChange={(v) => patch(selected._k, { photo: v })} disabled={!canEdit} />
                </Field>
              </fieldset>
              {canEdit && (
                <div className="flex flex-wrap gap-2 border-t border-[var(--mk-line)] pt-3">
                  <Button size="sm" disabled={selPath.length >= MAX_DEPTH} onClick={() => addChild(selected._k)}>
                    + Ichki band
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => (selected.children.length ? setConfirmDel(selected._k) : remove(selected._k))}>
                    O&apos;chirish
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!confirmDel}
        title="Bandni o'chirish"
        body={delItem ? `"${delItem.label.uz}" va uning ${countAll(delItem.children)} ta ichki bandi o'chiriladi (saqlagandan keyin savatga tushadi).` : ""}
        confirmLabel="O'chirish"
        tone="danger"
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => {
          if (confirmDel) remove(confirmDel);
          setConfirmDel(null);
        }}
      />
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-6 place-items-center rounded text-xs text-[var(--mk-fg-muted)] hover:bg-[var(--mk-active)] hover:text-[var(--mk-fg)] disabled:opacity-30">
      {children}
    </button>
  );
}
