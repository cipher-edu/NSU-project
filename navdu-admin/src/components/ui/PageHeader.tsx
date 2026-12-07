import Link from "next/link";
import { cn } from "./cn";
import { Icon } from "./icons";

export type Crumb = { label: React.ReactNode; href?: string };

/** Breadcrumb trail. Last item = current page (aria-current). */
export function Breadcrumbs({ items, className, label = "Yo'l" }: { items: Crumb[]; className?: string; label?: string }) {
  if (!items.length) return null;
  return (
    <nav aria-label={label} className={cn("min-w-0", className)}>
      <ol className="flex min-w-0 items-center gap-1 text-sm text-subtle">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className={cn("flex min-w-0 items-center gap-1", !last && "shrink-0")}>
              {c.href && !last ? (
                <Link href={c.href} className="rounded-xs hover:text-fg hover:underline underline-offset-2">
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={cn("truncate", last && "font-medium text-fg")}>
                  {c.label}
                </span>
              )}
              {!last ? <Icon name="chevronRight" size={13} className="text-disabled" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Page title row: title, optional meta/badges, primary actions on the right. */
export function PageHeader({
  title,
  description,
  meta,
  actions,
  breadcrumbs,
  tabs,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Inline after title (status pill, count badge) */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: Crumb[];
  /** Tabs row under the header */
  tabs?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-fg">{title}</h1>
            {meta}
          </div>
          {description ? <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {tabs}
    </header>
  );
}
