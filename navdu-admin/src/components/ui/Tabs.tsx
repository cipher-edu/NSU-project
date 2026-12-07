"use client";

import { useRef } from "react";
import { cn } from "./cn";

export type TabItem = { id: string; label: React.ReactNode; count?: number; disabled?: boolean; /** small status dot (e.g. missing translation) */ dot?: "danger" | "warning" | "success" };

export type TabsProps = {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Prefix for tab/panel ids so <TabPanel> can link via aria-controls */
  idBase: string;
  /** "line" = underline (page sections), "pill" = rounded chips (filters, i18n) */
  variant?: "line" | "pill";
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
};

/** Tab list with roving focus (←/→/Home/End). Automatic activation. */
export function Tabs({ items, value, onChange, idBase, variant = "line", size = "md", className, ...rest }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = items.filter((i) => !i.disabled);
  const onKey = (e: React.KeyboardEvent) => {
    const idx = enabled.findIndex((i) => i.id === value);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (idx + 1) % enabled.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = enabled.length - 1;
    if (next == null) return;
    e.preventDefault();
    onChange(enabled[next].id);
    ref.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(`${idBase}-tab-${enabled[next].id}`)}`)?.focus();
  };
  const dotCls = { danger: "bg-danger", warning: "bg-warning", success: "bg-success" } as const;
  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={rest["aria-label"]}
      onKeyDown={onKey}
      className={cn(variant === "line" ? "flex gap-1 border-b border-line" : "inline-flex flex-wrap gap-1 rounded-full bg-sunken p-1", className)}
    >
      {items.map((it) => {
        const sel = it.id === value;
        return (
          <button
            key={it.id}
            id={`${idBase}-tab-${it.id}`}
            type="button"
            role="tab"
            aria-selected={sel}
            aria-controls={`${idBase}-panel-${it.id}`}
            tabIndex={sel ? 0 : -1}
            disabled={it.disabled}
            onClick={() => onChange(it.id)}
            className={cn(
              "mk-focus-inset relative inline-flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors disabled:opacity-40",
              size === "sm" ? "text-xs" : "text-sm",
              variant === "line"
                ? cn("-mb-px border-b-2 px-3", size === "sm" ? "h-8" : "h-10", sel ? "border-primary text-fg" : "border-transparent text-muted hover:text-fg")
                : cn("rounded-full px-3", size === "sm" ? "h-6" : "h-7", sel ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"),
            )}
          >
            {it.label}
            {it.count != null ? (
              <span className={cn("mk-num rounded-full px-1.5 text-2xs leading-4", sel ? "bg-primary-soft text-primary-soft-fg" : "bg-neutral-soft text-neutral-fg")}>{it.count}</span>
            ) : null}
            {it.dot ? <span className={cn("size-1.5 rounded-full", dotCls[it.dot])} aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, id, value, children, className, keepMounted }: { idBase: string; id: string; value: string; children: React.ReactNode; className?: string; keepMounted?: boolean }) {
  const active = id === value;
  if (!active && !keepMounted) return null;
  return (
    <div role="tabpanel" id={`${idBase}-panel-${id}`} aria-labelledby={`${idBase}-tab-${id}`} hidden={!active} tabIndex={0} className={cn("focus-visible:outline-none", className)}>
      {children}
    </div>
  );
}
