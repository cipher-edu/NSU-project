import Link from "next/link";
import { cx } from "./cx";

/** URL asosidagi tablar (?tab=...). Server komponentda ishlaydi. */
export function TabLinks({ base, tabs, active }: { base: string; tabs: { id: string; label: string }[]; active: string }) {
  return (
    <nav aria-label="Bo'limlar" className="mb-3 inline-flex rounded-full border border-[var(--mk-line)] bg-[var(--mk-sunken)] p-0.5">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={`${base}?tab=${t.id}`}
          aria-current={active === t.id ? "page" : undefined}
          className={cx(
            "inline-flex h-7 items-center rounded-full px-3.5 text-[13px] font-medium",
            active === t.id ? "bg-[var(--mk-surface)] text-[var(--mk-fg)] shadow-[var(--mk-shadow-xs)]" : "text-[var(--mk-fg-muted)] hover:text-[var(--mk-fg)]",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
