"use client";

import { cn } from "./cn";
import { Icon } from "./icons";
import type { Tone } from "./Badge";

const dot: Record<Tone, string> = {
  neutral: "bg-subtle",
  primary: "bg-primary",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  violet: "bg-violet",
};

/** Kanban board: horizontally scrolling columns (orders by status, menu categories). */
export function Board({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div role="list" aria-label={label} className={cn("mk-scroll flex gap-3 overflow-x-auto pb-2", className)}>
      {children}
    </div>
  );
}

/** Column: pill header with count, cards, ghost "Qo'shish +" button. */
export function BoardColumn({
  title,
  count,
  tone = "neutral",
  children,
  onAdd,
  addLabel = "Qo'shish",
  width = 272,
  className,
}: {
  title: React.ReactNode;
  count?: number;
  tone?: Tone;
  children?: React.ReactNode;
  onAdd?: () => void;
  addLabel?: string;
  width?: number;
  className?: string;
}) {
  return (
    <section role="listitem" className={cn("flex shrink-0 flex-col gap-2", className)} style={{ width }}>
      <header className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3.5">
        <span className={cn("size-2 rounded-full", dot[tone])} aria-hidden />
        <h3 className="flex-1 truncate text-sm font-semibold text-fg">{title}</h3>
        {count != null ? <span className="mk-num rounded-full bg-sunken px-2 text-xs font-medium text-muted">{count}</span> : null}
      </header>
      <div className="flex flex-col gap-2 rounded-xl">{children}</div>
      {onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong text-sm font-medium text-muted transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary-soft-fg"
        >
          {addLabel}
          <Icon name="plus" size={14} />
        </button>
      ) : null}
    </section>
  );
}

/** Compact card inside a column. Renders as button when onClick given. */
export function BoardCard({
  title,
  meta,
  chips,
  footer,
  onClick,
  selected,
  className,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  chips?: React.ReactNode;
  footer?: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  className?: string;
}) {
  const cls = cn(
    "flex w-full flex-col gap-1.5 rounded-xl border bg-surface p-3 text-left transition-colors",
    selected ? "border-primary ring-1 ring-primary" : "border-line",
    onClick && "cursor-pointer hover:border-line-strong hover:bg-surface-2",
    className,
  );
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold text-fg">{title}</span>
      </div>
      {meta ? <div className="text-xs text-muted">{meta}</div> : null}
      {chips ? <div className="flex flex-wrap gap-1">{chips}</div> : null}
      {footer ? <div className="mt-0.5 flex items-center justify-between gap-2 border-t border-line-subtle pt-1.5 text-xs text-subtle">{footer}</div> : null}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} aria-pressed={selected}>
      {body}
    </button>
  ) : (
    <article className={cls}>{body}</article>
  );
}
