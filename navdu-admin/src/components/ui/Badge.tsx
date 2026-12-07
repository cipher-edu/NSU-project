import { cn } from "./cn";
import { Icon, type IconName } from "./icons";

export type Tone = "neutral" | "primary" | "accent" | "success" | "warning" | "danger" | "info" | "violet";

const tones: Record<Tone, { soft: string; dot: string }> = {
  neutral: { soft: "bg-neutral-soft text-neutral-fg border-neutral-line", dot: "bg-subtle" },
  primary: { soft: "bg-primary-soft text-primary-soft-fg border-[color-mix(in_srgb,var(--mk-primary),transparent_75%)]", dot: "bg-primary" },
  accent: { soft: "bg-accent-soft text-accent-fg border-[color-mix(in_srgb,var(--mk-accent),transparent_55%)]", dot: "bg-accent" },
  success: { soft: "bg-success-soft text-success-fg border-success-line", dot: "bg-success" },
  warning: { soft: "bg-warning-soft text-warning-fg border-warning-line", dot: "bg-warning" },
  danger: { soft: "bg-danger-soft text-danger-fg border-danger-line", dot: "bg-danger" },
  info: { soft: "bg-info-soft text-info-fg border-info-line", dot: "bg-info" },
  violet: { soft: "bg-violet-soft text-violet-fg border-violet-line", dot: "bg-violet" },
};

export type BadgeProps = {
  tone?: Tone;
  /** "soft" (default, bordered chip) | "outline" | "solid" */
  variant?: "soft" | "outline" | "solid";
  size?: "sm" | "md";
  icon?: IconName;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
  title?: string;
};

/** Small pill chip for counts, tags, categories. */
export function Badge({ tone = "neutral", variant = "soft", size = "sm", icon, dot, className, children, title }: BadgeProps) {
  const t = tones[tone];
  return (
    <span
      title={title}
      className={cn(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border font-medium",
        size === "sm" ? "h-5 px-2 text-xs" : "h-6 px-2.5 text-sm",
        variant === "soft" && t.soft,
        variant === "outline" && "border-line-strong bg-transparent text-muted",
        variant === "solid" && cn("border-transparent text-white", t.dot),
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 shrink-0 rounded-full", variant === "solid" ? "bg-white/80" : t.dot)} aria-hidden /> : null}
      {icon ? <Icon name={icon} size={12} /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

/* ---------- Status mapping (single source of truth for colors) ---------- */

export type OrderStatus = "new" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled";
export type LeadStatus = "new" | "in_progress" | "done" | "rejected";
export type PublishStatus = "draft" | "published" | "archived";

type StatusDef = { label: string; tone: Tone; icon?: IconName };

/** Labels are uz defaults; ru/en via i18n layer later (keys stay the same). */
export const ORDER_STATUS: Record<OrderStatus, StatusDef> = {
  new: { label: "Yangi", tone: "info" },
  confirmed: { label: "Tasdiqlangan", tone: "primary" },
  preparing: { label: "Tayyorlanmoqda", tone: "warning" },
  ready: { label: "Tayyor", tone: "violet" },
  completed: { label: "Yakunlangan", tone: "success" },
  cancelled: { label: "Bekor qilingan", tone: "danger" },
};

export const LEAD_STATUS: Record<LeadStatus, StatusDef> = {
  new: { label: "Yangi", tone: "info" },
  in_progress: { label: "Ishlanmoqda", tone: "warning" },
  done: { label: "Yakunlandi", tone: "success" },
  rejected: { label: "Rad etildi", tone: "neutral" },
};

export const PUBLISH_STATUS: Record<PublishStatus, StatusDef> = {
  draft: { label: "Qoralama", tone: "neutral" },
  published: { label: "E'lon qilingan", tone: "success" },
  archived: { label: "Arxiv", tone: "warning" },
};

/** Status pill with dot. Pass a known map + key, or a custom tone/label. */
export function StatusPill<K extends string>({
  status,
  map,
  label,
  tone,
  size = "sm",
  className,
}: {
  status?: K;
  map?: Record<K, StatusDef>;
  label?: React.ReactNode;
  tone?: Tone;
  size?: "sm" | "md";
  className?: string;
}) {
  const def = status && map ? map[status] : undefined;
  return (
    <Badge tone={tone ?? def?.tone ?? "neutral"} size={size} dot className={className}>
      {label ?? def?.label ?? status}
    </Badge>
  );
}
