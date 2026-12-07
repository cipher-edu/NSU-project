"use client";

import { useMemo, useState } from "react";
import { cn } from "./cn";
import { Icon } from "./icons";
import { Checkbox } from "./Choice";
import { DropdownMenu } from "./Menu";
import { IconButton, Button } from "./Button";
import { EmptyState, Skeleton } from "./Feedback";
import { Pagination, type PaginationProps } from "./Pagination";
import { useUiStrings } from "./strings";

export type SortDir = "asc" | "desc";
export type SortState = { id: string; dir: SortDir } | null;
export type Density = "compact" | "comfortable";

export type Column<T> = {
  id: string;
  header: React.ReactNode;
  /** Cell renderer; default renders String(row[id]) */
  cell?: (row: T) => React.ReactNode;
  /** Value used for client-side sorting (when no onSortChange) */
  sortValue?: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  /** CSS width, e.g. 120 or "20%" */
  width?: number | string;
  /** Can be hidden from the column menu (default true) */
  hideable?: boolean;
  defaultHidden?: boolean;
  /** Keep text on one line with ellipsis (needs width) */
  truncate?: boolean;
  /** Allow wrapping (cells are nowrap by default, ERP density) */
  wrap?: boolean;
  /** Label for column menu when header isn't a string */
  menuLabel?: string;
};

export type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Accessible table caption (visually hidden) */
  caption: string;
  /** Controlled sort (server-side: map to ?sort=-createdAt). Omit onSortChange for client-side sort */
  sort?: SortState;
  onSortChange?: (s: SortState) => void;
  /** Row selection: provide both to enable checkboxes */
  selected?: Set<string>;
  onSelectedChange?: (s: Set<string>) => void;
  /** Bulk action bar content shown when ≥1 row selected */
  bulkActions?: (ids: string[], clear: () => void) => React.ReactNode;
  pagination?: PaginationProps;
  loading?: boolean;
  error?: React.ReactNode;
  onRetry?: () => void;
  empty?: React.ReactNode;
  onRowClick?: (row: T) => void;
  /** Row actions (kebab) at the end of each row */
  rowActions?: (row: T) => React.ReactNode;
  density?: Density;
  onDensityChange?: (d: Density) => void;
  /** Left side of the table's own toolbar (search, filters) */
  toolbar?: React.ReactNode;
  stickyHeader?: boolean;
  /** Max height of scroll area (for sticky header). Default: none (page scroll) */
  maxHeight?: number | string;
  className?: string;
};

const alignCls = { left: "text-left", right: "text-right", center: "text-center" } as const;

/** ERP data grid: sort, column visibility, selection + bulk bar, pagination, density, states. */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  sort: sortProp,
  onSortChange,
  selected,
  onSelectedChange,
  bulkActions,
  pagination,
  loading,
  error,
  onRetry,
  empty,
  onRowClick,
  rowActions,
  density: densityProp,
  onDensityChange,
  toolbar,
  stickyHeader = true,
  maxHeight,
  className,
}: DataTableProps<T>) {
  const t = useUiStrings();
  const [localSort, setLocalSort] = useState<SortState>(null);
  const sort = sortProp !== undefined ? sortProp : localSort;
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.id)));
  const [localDensity, setLocalDensity] = useState<Density>("comfortable");
  const density = densityProp ?? localDensity;
  const setDensity = (d: Density) => (onDensityChange ? onDensityChange(d) : setLocalDensity(d));

  const visible = columns.filter((c) => !hidden.has(c.id));
  const selectable = !!selected && !!onSelectedChange;

  const viewRows = useMemo(() => {
    if (onSortChange || !sort) return rows;
    const col = columns.find((c) => c.id === sort.id);
    if (!col) return rows;
    const get = col.sortValue ?? ((r: T) => (r as Record<string, unknown>)[col.id] as string | number);
    const out = [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      if (x == null) return 1;
      if (y == null) return -1;
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "uz");
      return sort.dir === "asc" ? r : -r;
    });
    return out;
  }, [rows, sort, columns, onSortChange]);

  const toggleSort = (id: string) => {
    const next: SortState = !sort || sort.id !== id ? { id, dir: "asc" } : sort.dir === "asc" ? { id, dir: "desc" } : null;
    if (onSortChange) onSortChange(next);
    else setLocalSort(next);
  };

  const ids = viewRows.map(getRowId);
  const selCount = selectable ? ids.filter((id) => selected!.has(id)).length : 0;
  const allSel = selCount > 0 && selCount === ids.length;
  const toggleAll = () => {
    const s = new Set(selected);
    if (allSel) ids.forEach((id) => s.delete(id));
    else ids.forEach((id) => s.add(id));
    onSelectedChange!(s);
  };
  const toggleOne = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    onSelectedChange!(s);
  };
  const clearSel = () => onSelectedChange?.(new Set());
  const colSpan = visible.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0);

  const colMenu = columns
    .filter((c) => c.hideable !== false)
    .map((c) => ({
      id: c.id,
      label: c.menuLabel ?? (typeof c.header === "string" ? c.header : c.id),
      checked: !hidden.has(c.id),
      onSelect: () => {
        const h = new Set(hidden);
        if (h.has(c.id)) h.delete(c.id);
        else if (visible.length > 1) h.add(c.id);
        setHidden(h);
      },
    }));

  const cellPad = "px-[var(--mk-cell-px)]";

  return (
    <div data-density={density} className={cn("flex min-w-0 flex-col rounded-panel border border-line bg-surface", className)}>
      {/* Toolbar / bulk bar */}
      <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        {selectable && selected!.size > 0 && bulkActions ? (
          <div className="flex flex-1 flex-wrap items-center gap-2" role="region" aria-label={t.selectedCount(selected!.size)}>
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-sm font-medium text-primary-soft-fg">
              <Icon name="check" size={14} />
              {t.selectedCount(selected!.size)}
            </span>
            {bulkActions(Array.from(selected!), clearSel)}
            <Button size="sm" variant="ghost" onClick={clearSel}>
              {t.clear}
            </Button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
        )}
        <div className="flex items-center gap-1">
          <IconButton
            icon={density === "compact" ? "rows" : "menu"}
            size="sm"
            label={`${t.density}: ${density === "compact" ? t.densityCompact : t.densityComfortable}`}
            onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
          />
          <DropdownMenu
            align="end"
            items={[{ type: "label", id: "_l", label: t.columns }, ...colMenu]}
            trigger={(p) => <IconButton {...p} icon="columns" size="sm" label={t.columns} />}
          />
        </div>
      </div>

      <div className="mk-scroll relative overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-sm" aria-busy={loading || undefined}>
          <caption className="sr-only">{caption}</caption>
          <thead className={cn(stickyHeader && "sticky top-0 z-[var(--mk-z-sticky)]")}>
            <tr>
              {selectable ? (
                <th scope="col" className={cn("w-10 border-b border-line bg-surface-2", cellPad)}>
                  <Checkbox aria-label={t.selectAll} checked={allSel} indeterminate={selCount > 0 && !allSel} onChange={toggleAll} disabled={!ids.length} />
                </th>
              ) : null}
              {visible.map((c) => {
                const active = sort?.id === c.id;
                const ariaSort = active ? (sort!.dir === "asc" ? "ascending" : "descending") : c.sortable ? "none" : undefined;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={ariaSort}
                    style={{ width: c.width }}
                    className={cn("h-9 whitespace-nowrap border-b border-line bg-surface-2 text-xs font-semibold text-muted", cellPad, alignCls[c.align ?? "left"])}
                  >
                    {c.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.id)}
                        className={cn("-mx-1 inline-flex items-center gap-1 rounded-xs px-1 hover:text-fg", active && "text-fg", c.align === "right" && "flex-row-reverse")}
                      >
                        {c.header}
                        <Icon name={active ? (sort!.dir === "asc" ? "arrowUp" : "arrowDown") : "chevronsUpDown"} size={12} className={active ? "" : "opacity-50"} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
              {rowActions ? <th scope="col" className="w-10 border-b border-line bg-surface-2"><span className="sr-only">{t.more}</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: Math.min(pagination?.size ?? 8, 8) }, (_, i) => (
                <tr key={`sk${i}`} style={{ height: "var(--mk-row-h)" }}>
                  {selectable ? <td className={cn("border-b border-line-subtle", cellPad)}><Skeleton width={16} height={16} /></td> : null}
                  {visible.map((c, j) => (
                    <td key={c.id} className={cn("border-b border-line-subtle", cellPad)}>
                      <Skeleton width={`${50 + ((i * 7 + j * 13) % 40)}%`} />
                    </td>
                  ))}
                  {rowActions ? <td className="border-b border-line-subtle" /> : null}
                </tr>
              ))
            ) : error ? (
              <tr>
                <td colSpan={colSpan}>
                  <EmptyState
                    icon="alert"
                    title={t.errorTitle}
                    description={typeof error === "string" ? error : undefined}
                    action={onRetry ? <Button size="sm" iconLeft="refresh" onClick={onRetry}>{t.retry}</Button> : undefined}
                  />
                </td>
              </tr>
            ) : viewRows.length === 0 ? (
              <tr>
                <td colSpan={colSpan}>{empty ?? <EmptyState title={t.emptyTitle} />}</td>
              </tr>
            ) : (
              viewRows.map((row) => {
                const id = getRowId(row);
                const isSel = selectable && selected!.has(id);
                return (
                  <tr
                    key={id}
                    aria-selected={selectable ? isSel : undefined}
                    onClick={onRowClick ? (e) => {
                      if ((e.target as HTMLElement).closest("button,a,input,label,select,[role=menu]")) return;
                      onRowClick(row);
                    } : undefined}
                    className={cn("group transition-colors", isSel ? "bg-selected" : "hover:bg-hover", onRowClick && "cursor-pointer")}
                    style={{ height: "var(--mk-row-h)" }}
                  >
                    {selectable ? (
                      <td className={cn("border-b border-line-subtle", cellPad)}>
                        <Checkbox aria-label={t.selectRow} checked={isSel} onChange={() => toggleOne(id)} />
                      </td>
                    ) : null}
                    {visible.map((c) => (
                      <td
                        key={c.id}
                        className={cn("border-b border-line-subtle text-fg", cellPad, alignCls[c.align ?? "left"], c.align === "right" && "mk-num", !c.wrap && "whitespace-nowrap", c.truncate && "max-w-0 truncate")}
                      >
                        {c.cell ? c.cell(row) : String((row as Record<string, unknown>)[c.id] ?? "")}
                      </td>
                    ))}
                    {rowActions ? <td className="border-b border-line-subtle pr-2 text-right">{rowActions(row)}</td> : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pagination ? <Pagination {...pagination} className="border-t border-line px-3 py-2" /> : null}
    </div>
  );
}
