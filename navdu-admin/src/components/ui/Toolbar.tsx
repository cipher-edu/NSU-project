"use client";

import { cn } from "./cn";
import { Icon } from "./icons";
import { useUiStrings } from "./strings";

/** Horizontal bar: left = search/filters, right = actions. Wraps on small screens. */
export function Toolbar({ children, end, className }: { children?: React.ReactNode; end?: React.ReactNode; className?: string }) {
  return (
    <div role="toolbar" className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {end ? <div className="flex items-center gap-2">{end}</div> : null}
    </div>
  );
}

export type FilterChipOption = { value: string; label: React.ReactNode; count?: number };

/** Pill filter chips (single select, e.g. status quick filters). "" = all. */
export function FilterChips({ options, value, onChange, label, className }: { options: FilterChipOption[]; value: string; onChange: (v: string) => void; label?: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={sel}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-[var(--mk-h-sm)] items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors",
              sel ? "border-primary bg-primary text-primary-fg" : "border-line-strong bg-surface text-muted hover:bg-hover hover:text-fg",
            )}
          >
            {o.label}
            {o.count != null ? <span className={cn("mk-num text-xs", sel ? "opacity-80" : "text-subtle")}>{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export type ActiveFilter = { id: string; label: React.ReactNode };

/** FilterBar: filter controls + removable active-filter chips + clear all. */
export function FilterBar({ children, active = [], onRemove, onClear, className }: { children?: React.ReactNode; active?: ActiveFilter[]; onRemove?: (id: string) => void; onClear?: () => void; className?: string }) {
  const t = useUiStrings();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {active.length ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Icon name="filter" size={13} className="text-subtle" />
          {active.map((f) => (
            <span key={f.id} className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface-2 pl-2.5 pr-1 text-xs text-fg">
              {f.label}
              {onRemove ? (
                <button type="button" aria-label={`${t.remove}: ${typeof f.label === "string" ? f.label : f.id}`} onClick={() => onRemove(f.id)} className="grid size-4 place-items-center rounded-full text-subtle hover:bg-hover hover:text-fg">
                  <Icon name="x" size={11} />
                </button>
              ) : null}
            </span>
          ))}
          {onClear ? (
            <button type="button" onClick={onClear} className="ml-1 text-xs font-medium text-link hover:underline">
              {t.clear}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
