"use client";
/**
 * ResourceListPage — ro'yxat ekrani qolipi: sarlavha + toolbar (qidiruv, filtrlar) + jadval + sahifalash + bulk bar.
 * Holat URL'da saqlanadi (?q=&sort=&page=&size=&f.<kalit>=). Ma'lumotni server sahifa (page.tsx) yuklaydi
 * va `rows` + `meta` sifatida beradi; bu komponent faqat URL'ni o'zgartiradi (router.replace) — server qayta yuklaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, ConfirmDialog, EmptyState, Skeleton, cx, inputCls, toast } from "./_temp-ui";
import type { ActionResult, ListMeta } from "./types";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  width?: number | string;
};

export type FilterDef = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
};

export type BulkAction = {
  key: string;
  label: string;
  tone?: "primary" | "danger";
  confirm?: (count: number) => string;
  run: (ids: string[]) => Promise<ActionResult>;
  /** true: the action opens its own UI (dialog) — no success toast, selection kept. */
  silent?: boolean;
};

export type ResourceListPageProps<T> = {
  title: string;
  description?: string;
  rows: T[];
  meta: ListMeta;
  columns: Column<T>[];
  getRowId: (row: T) => string;
  filters?: FilterDef[];
  bulkActions?: BulkAction[];
  /** "Yangi" tugmasi (N). */
  onCreate?: () => void;
  createLabel?: string;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => ReactNode;
  toolbarExtra?: ReactNode;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Server xatosi (ro'yxat yuklanmadi). */
  error?: string | null;
};

export function ResourceListPage<T>(props: ResourceListPageProps<T>) {
  const { rows, meta, columns, getRowId, filters = [], bulkActions = [] } = props;
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(-1);
  const [confirm, setConfirm] = useState<BulkAction | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const lastPushedQ = useRef(urlQ);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (urlQ !== lastPushedQ.current) {
      lastPushedQ.current = urlQ;
      setQ(urlQ);
    }
  }, [urlQ]);

  const setParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (resetPage && !("page" in patch)) next.delete("page");
      startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
    },
    [sp, router, pathname],
  );

  // Qidiruv: 300 ms debounce
  useEffect(() => {
    const cur = sp.get("q") ?? "";
    if (q === cur) return;
    const t = setTimeout(() => {
      lastPushedQ.current = q;
      setParams({ q });
    }, 300);
    return () => clearTimeout(t);
  }, [q, sp, setParams]);

  // Ma'lumot o'zgarganda tanlovni tozalash
  const rowKey = useMemo(() => rows.map(getRowId).join(","), [rows, getRowId]);
  useEffect(() => {
    setSelected(new Set());
    setCursor(-1);
  }, [rowKey]);

  const sort = sp.get("sort");
  const sortKey = sort?.replace(/^-/, "") ?? null;
  const sortDir = sort ? (sort.startsWith("-") ? "desc" : "asc") : null;
  const toggleSort = (key: string) => {
    const next = sortKey !== key ? key : sortDir === "asc" ? `-${key}` : null;
    setParams({ sort: next });
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allIds = rows.map(getRowId);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.has(id));

  // Klaviatura: / N J K Enter X
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" && props.onCreate) {
        e.preventDefault();
        props.onCreate();
      } else if (e.key === "j") setCursor((c) => Math.min(rows.length - 1, c + 1));
      else if (e.key === "k") setCursor((c) => Math.max(0, c - 1));
      else if (e.key === "Enter" && cursor >= 0 && rows[cursor]) props.onRowClick?.(rows[cursor]);
      else if (e.key === "x" && cursor >= 0 && rows[cursor] && bulkActions.length) toggle(getRowId(rows[cursor]));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const runBulk = async (a: BulkAction) => {
    if (bulkBusy) return;
    const ids = [...selected];
    setBulkBusy(true);
    try {
      const res = await a.run(ids);
      if (res.ok && a.silent) return;
      if (res.ok) {
        toast.success(`${a.label}: ${ids.length} ta yozuv`);
        setSelected(new Set());
        router.refresh();
      } else toast.error(res.message);
    } catch {
      toast.error("Tarmoq xatosi — amal bajarilmadi");
    } finally {
      setBulkBusy(false);
    }
  };

  const activeFilters = filters.filter((f) => sp.get(`f.${f.key}`));
  const hasQuery = !!sp.get("q") || activeFilters.length > 0;
  const pages = Math.max(1, Math.ceil(meta.total / meta.size));
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.size + 1;
  const to = Math.min(meta.total, meta.page * meta.size);
  const selectable = bulkActions.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--mk-fg)]">
            {props.title} <span className="ml-1 text-sm font-normal text-[var(--mk-fg-subtle)] tabular-nums">{meta.total}</span>
          </h1>
          {props.description && <p className="text-[13px] text-[var(--mk-fg-muted)]">{props.description}</p>}
        </div>
        {props.onCreate && (
          <Button variant="primary" onClick={props.onCreate} title="Yangi (N)">
            + {props.createLabel ?? "Yangi"}
          </Button>
        )}
      </div>

      <div className="rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] shadow-[var(--mk-shadow-xs)]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--mk-line)] p-2">
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={props.searchPlaceholder ?? "Qidirish…  /"}
            aria-label="Qidirish"
            className={cx(inputCls, "w-64")}
          />
          {filters.map((f) => (
            <select
              key={f.key}
              aria-label={f.label}
              value={sp.get(`f.${f.key}`) ?? ""}
              onChange={(e) => setParams({ [`f.${f.key}`]: e.target.value || null })}
              className={cx(inputCls, "w-auto pr-6", sp.get(`f.${f.key}`) && "border-[var(--mk-primary)] bg-[var(--mk-primary-soft)]")}
            >
              <option value="">{f.label}: barchasi</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ))}
          {hasQuery && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ("");
                setParams(Object.fromEntries([["q", null], ...filters.map((f) => [`f.${f.key}`, null])]));
              }}
            >
              Filtrlarni tozalash
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {pending && <span className="text-xs text-[var(--mk-fg-subtle)]">Yuklanmoqda…</span>}
            {props.toolbarExtra}
          </div>
        </div>

        {/* Bulk bar */}
        {selectable && selected.size > 0 && (
          <div className="flex items-center gap-2 border-b border-[var(--mk-line)] bg-[var(--mk-selected)] px-3 py-1.5 text-[13px]">
            <span className="font-medium">{selected.size} ta tanlandi</span>
            {bulkActions.map((a) => (
              <Button key={a.key} size="sm" variant={a.tone === "danger" ? "danger" : "secondary"} onClick={() => (a.confirm ? setConfirm(a) : runBulk(a))}>
                {a.label}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Tanlovni tozalash
            </Button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          {props.error ? (
            <EmptyState
              title="Ma'lumotni yuklab bo'lmadi"
              description={props.error}
              action={<Button onClick={() => router.refresh()}>Qayta urinish</Button>}
            />
          ) : rows.length === 0 && !pending ? (
            hasQuery ? (
              <EmptyState
                title="Hech narsa topilmadi"
                description="Qidiruv yoki filtrlarni o'zgartirib ko'ring."
                action={
                  <Button
                    onClick={() => {
                      setQ("");
                      setParams(Object.fromEntries([["q", null], ...filters.map((f) => [`f.${f.key}`, null])]));
                    }}
                  >
                    Filtrlarni tozalash
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title={props.emptyTitle ?? "Hali yozuv yo'q"}
                description={props.emptyDescription}
                action={props.onCreate && <Button variant="primary" onClick={props.onCreate}>+ {props.createLabel ?? "Yangi"}</Button>}
              />
            )
          ) : (
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[var(--mk-surface-2)]">
                <tr className="border-b border-[var(--mk-line)] text-left text-xs text-[var(--mk-fg-muted)]">
                  {selectable && (
                    <th className="w-9 px-3">
                      <input
                        type="checkbox"
                        aria-label="Hammasini tanlash"
                        checked={allSelected}
                        onChange={() => setSelected(allSelected ? new Set() : new Set(allIds))}
                      />
                    </th>
                  )}
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      style={{ width: c.width }}
                      className={cx("h-9 px-[var(--mk-cell-px)] font-medium whitespace-nowrap", c.align === "right" && "text-right", c.align === "center" && "text-center")}
                      aria-sort={sortKey === c.key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                    >
                      {c.sortable ? (
                        <button type="button" className="inline-flex items-center gap-1 hover:text-[var(--mk-fg)]" onClick={() => toggleSort(c.key)}>
                          {c.header}
                          <span className="text-[10px]">{sortKey === c.key ? (sortDir === "asc" ? "▲" : "▼") : "↕"}</span>
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  ))}
                  {props.rowActions && <th className="w-10" />}
                </tr>
              </thead>
              <tbody className={cx(pending && "opacity-60")}>
                {rows.length === 0 && pending
                  ? Array.from({ length: 8 }).map((_, i) => (
                      <tr key={i} className="border-b border-[var(--mk-line-subtle)]">
                        <td colSpan={columns.length + 2} className="px-3 py-2.5">
                          <Skeleton className="h-4 w-full" />
                        </td>
                      </tr>
                    ))
                  : rows.map((r, i) => {
                      const id = getRowId(r);
                      return (
                        <tr
                          key={id}
                          onClick={() => props.onRowClick?.(r)}
                          className={cx(
                            "h-[var(--mk-row-h)] border-b border-[var(--mk-line-subtle)] hover:bg-[var(--mk-hover)]",
                            props.onRowClick && "cursor-pointer",
                            selected.has(id) && "bg-[var(--mk-selected)]",
                            cursor === i && "outline-2 -outline-offset-2 outline-[var(--mk-ring)]",
                          )}
                        >
                          {selectable && (
                            <td className="px-3" onClick={(e) => e.stopPropagation()}>
                              <input type="checkbox" aria-label="Tanlash" checked={selected.has(id)} onChange={() => toggle(id)} />
                            </td>
                          )}
                          {columns.map((c) => (
                            <td
                              key={c.key}
                              className={cx(
                                "px-[var(--mk-cell-px)] text-[var(--mk-fg)]",
                                c.align === "right" && "text-right tabular-nums",
                                c.align === "center" && "text-center",
                              )}
                            >
                              {c.cell(r)}
                            </td>
                          ))}
                          {props.rowActions && (
                            <td className="px-2 text-right" onClick={(e) => e.stopPropagation()}>
                              {props.rowActions(r)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {meta.total > 0 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--mk-fg-muted)]">
            <span className="tabular-nums">
              {from}–{to} / {meta.total}
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="Sahifa hajmi"
                value={meta.size}
                onChange={(e) => setParams({ size: e.target.value })}
                className={cx(inputCls, "h-7 w-auto")}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} ta
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={meta.page <= 1} onClick={() => setParams({ page: String(meta.page - 1) }, false)}>
                ‹ Oldingi
              </Button>
              <span className="tabular-nums">
                {meta.page} / {pages}
              </span>
              <Button size="sm" disabled={meta.page >= pages} onClick={() => setParams({ page: String(meta.page + 1) }, false)}>
                Keyingi ›
              </Button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.label ?? ""}
        body={confirm?.confirm?.(selected.size)}
        tone={confirm?.tone === "danger" ? "danger" : "primary"}
        confirmLabel={confirm?.label}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const a = confirm;
          setConfirm(null);
          if (a) void runBulk(a);
        }}
      />
    </div>
  );
}
