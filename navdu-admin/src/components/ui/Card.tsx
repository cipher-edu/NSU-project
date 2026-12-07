import { cn } from "./cn";
import { Icon, type IconName } from "./icons";
import { Skeleton } from "./Feedback";

/**
 * Card / Panel — rounded panel with 1px border, no heavy shadow.
 * Header strip: title (uppercase "eyebrow" option) + actions at the right (pill buttons).
 */
export function Card({
  title,
  subtitle,
  actions,
  eyebrow,
  children,
  footer,
  padding = "md",
  className,
  bodyClassName,
  as: Tag = "section",
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Render title as compact uppercase strip (e.g. "16 - GURUH") */
  eyebrow?: boolean;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  padding?: "none" | "sm" | "md";
  className?: string;
  bodyClassName?: string;
  as?: "section" | "div" | "article";
}) {
  const pad = padding === "none" ? "" : padding === "sm" ? "p-3" : "p-4 md:p-5";
  return (
    <Tag className={cn("flex min-w-0 flex-col rounded-panel border border-line bg-surface", className)}>
      {title || actions ? (
        <header className={cn("flex min-h-12 items-center justify-between gap-3 border-b border-line-subtle", padding === "none" ? "px-4 py-2.5" : "px-4 py-2.5 md:px-5")}>
          <div className="min-w-0">
            {title ? (
              <h2 className={cn("truncate text-fg", eyebrow ? "text-xs font-semibold uppercase tracking-wider text-muted" : "text-base font-semibold")}>{title}</h2>
            ) : null}
            {subtitle ? <p className="truncate text-xs text-subtle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1", pad, bodyClassName)}>{children}</div>
      {footer ? <footer className="border-t border-line-subtle px-4 py-2.5 md:px-5">{footer}</footer> : null}
    </Tag>
  );
}

/** KPI tile: big number + muted caption + optional delta. */
export function Stat({
  label,
  value,
  unit,
  delta,
  deltaLabel,
  icon,
  loading,
  className,
  children,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  /** Percentage change; positive = good (green) unless invert */
  delta?: number;
  deltaLabel?: React.ReactNode;
  icon?: IconName;
  loading?: boolean;
  className?: string;
  /** Extra visual (sparkline, progress) under the number */
  children?: React.ReactNode;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <div className={cn("flex min-w-0 flex-col gap-2 rounded-panel border border-line bg-surface p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm text-muted">{label}</span>
        {icon ? (
          <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary-soft-fg">
            <Icon name={icon} size={16} />
          </span>
        ) : null}
      </div>
      {loading ? (
        <Skeleton height={32} width="60%" />
      ) : (
        <div className="flex items-baseline gap-1.5">
          <span className="mk-num text-3xl font-semibold tracking-tight text-fg">{value}</span>
          {unit ? <span className="text-sm text-subtle">{unit}</span> : null}
        </div>
      )}
      {delta != null || deltaLabel ? (
        <div className="flex items-center gap-1.5 text-xs">
          {delta != null ? (
            <span className={cn("mk-num inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium", up ? "bg-success-soft text-success-fg" : "bg-danger-soft text-danger-fg")}>
              <Icon name={up ? "trendUp" : "trendDown"} size={12} />
              {up ? "+" : ""}
              {delta}%
            </span>
          ) : null}
          {deltaLabel ? <span className="text-subtle">{deltaLabel}</span> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Horizontal progress bar with label + value. */
export function ProgressBar({ label, value, max = 100, tone = "primary", valueLabel, className }: { label?: React.ReactNode; value: number; max?: number; tone?: "primary" | "accent" | "success" | "warning" | "danger"; valueLabel?: React.ReactNode; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const bar = { primary: "bg-chart-1", accent: "bg-chart-2", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {label || valueLabel ? (
        <div className="flex justify-between text-xs">
          <span className="text-muted">{label}</span>
          <span className="mk-num font-medium text-fg">{valueLabel ?? `${Math.round(pct)}%`}</span>
        </div>
      ) : null}
      <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={typeof label === "string" ? label : undefined} className="h-2 overflow-hidden rounded-full bg-sunken">
        <div className={cn("h-full rounded-full transition-[width] duration-[var(--mk-dur-slow)]", bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Donut with % in the centre. */
export function Donut({ value, size = 112, thickness = 12, label, tone = "primary" }: { value: number; size?: number; thickness?: number; label?: React.ReactNode; tone?: "primary" | "accent" }) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${pct}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--mk-sunken)" strokeWidth={thickness} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone === "accent" ? "var(--mk-chart-2)" : "var(--mk-chart-1)"}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
        />
      </svg>
      <span className="absolute flex flex-col items-center leading-tight">
        <span className="mk-num text-xl font-semibold text-fg">{pct}%</span>
        {label ? <span className="text-2xs text-subtle">{label}</span> : null}
      </span>
    </div>
  );
}

/** Rounded bar chart, alternating primary/slate tones. Labels under bars. */
export function BarChart({ data, height = 140, format }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2" style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${format ? format(d.value) : d.value}`).join(", ")}>
      {data.map((d, i) => (
        <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <div title={format ? format(d.value) : String(d.value)} className={cn("w-full max-w-9 rounded-md", i % 2 ? "bg-chart-3" : "bg-chart-1")} style={{ height: `${(d.value / max) * 100}%`, minHeight: 4 }} />
          <span className="truncate text-2xs text-subtle">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Smooth area chart (SVG). */
export function AreaChart({ data, height = 120 }: { data: number[]; height?: number }) {
  const w = 300;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, height - 6 - (v / max) * (height - 16)] as const);
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${acc} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <path d={`${d} L${w},${height} L0,${height} Z`} fill="var(--mk-chart-fill)" />
      <path d={d} fill="none" stroke="var(--mk-chart-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export type HeatCell = { date: string; level: "done" | "warn" | "empty" };

/** Calendar heatmap grid (7 rows = weekdays). */
export function Heatmap({ cells, legend }: { cells: HeatCell[]; legend?: { done: string; warn: string; empty: string } }) {
  const cls = { done: "bg-heat-done", warn: "bg-heat-warn", empty: "bg-heat-empty" };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto" style={{ gridAutoColumns: "14px" }}>
        {cells.map((c) => (
          <span key={c.date} title={`${c.date}`} className={cn("size-3.5 rounded-[4px]", cls[c.level])} />
        ))}
      </div>
      {legend ? (
        <div className="flex flex-wrap gap-1.5">
          {(["done", "warn", "empty"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs text-muted">
              <span className={cn("size-2.5 rounded-[3px]", cls[k])} />
              {legend[k]}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
