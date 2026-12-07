"use client";

import { cn } from "./cn";
import { IconButton } from "./Button";
import { useUiStrings } from "./strings";

export type PaginationProps = {
  page: number;
  size: number;
  total: number;
  onPageChange: (page: number) => void;
  onSizeChange?: (size: number) => void;
  sizes?: number[];
  className?: string;
};

function pageList(page: number, pages: number): Array<number | "…"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: Array<number | "…"> = [1];
  const s = Math.max(2, page - 1);
  const e = Math.min(pages - 1, page + 1);
  if (s > 2) out.push("…");
  for (let i = s; i <= e; i++) out.push(i);
  if (e < pages - 1) out.push("…");
  out.push(pages);
  return out;
}

/** Matches API meta { page, size, total }. */
export function Pagination({ page, size, total, onPageChange, onSizeChange, sizes = [20, 50, 100], className }: PaginationProps) {
  const t = useUiStrings();
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  return (
    <nav aria-label={t.pagination} className={cn("flex flex-wrap items-center justify-between gap-3 text-sm text-muted", className)}>
      <div className="flex items-center gap-3">
        <span className="mk-num">{t.pageOf(from, to, total)}</span>
        {onSizeChange ? (
          <label className="flex items-center gap-1.5">
            <span className="hidden sm:inline">{t.rowsPerPage}</span>
            <select
              value={size}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              className="h-[var(--mk-h-sm)] rounded-md border border-line-strong bg-surface px-1.5 text-sm text-fg"
            >
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <IconButton icon="chevronLeft" label={t.prevPage} size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} />
        <ul className="hidden items-center gap-1 sm:flex">
          {pageList(page, pages).map((p, i) =>
            p === "…" ? (
              <li key={`e${i}`} className="px-1 text-subtle">
                …
              </li>
            ) : (
              <li key={p}>
                <button
                  type="button"
                  aria-label={t.page(p)}
                  aria-current={p === page ? "page" : undefined}
                  onClick={() => onPageChange(p)}
                  className={cn(
                    "mk-num h-[var(--mk-h-sm)] min-w-[var(--mk-h-sm)] rounded-md px-1.5 text-sm transition-colors",
                    p === page ? "bg-primary font-semibold text-primary-fg" : "text-fg hover:bg-hover",
                  )}
                >
                  {p}
                </button>
              </li>
            ),
          )}
        </ul>
        <span className="mk-num px-2 sm:hidden">
          {page} / {pages}
        </span>
        <IconButton icon="chevronRight" label={t.nextPage} size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)} />
      </div>
    </nav>
  );
}
