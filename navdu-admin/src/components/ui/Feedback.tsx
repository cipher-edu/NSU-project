import { cn } from "./cn";
import { Icon, type IconName } from "./icons";

/** Spinner (decorative; parent sets aria-busy). */
export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cn("animate-spin", className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Loading placeholder block. */
export function Skeleton({ className, width, height, rounded = "md" }: { className?: string; width?: number | string; height?: number | string; rounded?: "sm" | "md" | "full" }) {
  return (
    <span
      aria-hidden="true"
      className={cn("mk-skeleton block", rounded === "full" ? "rounded-full" : rounded === "sm" ? "rounded-xs" : "rounded-sm", className)}
      style={{ width, height: height ?? 12 }}
    />
  );
}

/** Keyboard key hint, e.g. <Kbd>⌘</Kbd><Kbd>K</Kbd> */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line-strong bg-surface-2 px-1 font-sans text-2xs font-medium text-muted shadow-[inset_0_-1px_0_var(--mk-line)]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

/** Empty / zero-data state for tables and pages. */
export function EmptyState({
  icon = "inbox",
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: IconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "gap-2 py-8" : "gap-3 py-14", className)}>
      <span className="grid size-11 place-items-center rounded-xl bg-sunken text-subtle">
        <Icon name={icon} size={20} />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="text-base font-semibold text-fg">{title}</p>
        {description ? <p className="text-sm text-muted">{description}</p> : null}
      </div>
      {action ? <div className="mt-1 flex gap-2">{action}</div> : null}
    </div>
  );
}

/** Inline alert / callout. */
export function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const map = {
    info: ["bg-info-soft border-info-line text-info-fg", "info"],
    success: ["bg-success-soft border-success-line text-success-fg", "checkCircle"],
    warning: ["bg-warning-soft border-warning-line text-warning-fg", "alert"],
    danger: ["bg-danger-soft border-danger-line text-danger-fg", "xCircle"],
  } as const;
  const [cls, icon] = map[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm", cls, className)}>
      <Icon name={icon} size={16} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="text-fg/80 dark:text-fg/85">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
