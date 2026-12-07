"use client";
/** Jadval katakchalari uchun kichik yordamchilar. */
import { Badge, Switch } from "./_temp-ui";
import { formatMoney, tr, type I18n } from "./types";

export function ActiveBadge({ value }: { value: unknown }) {
  return value === false ? <Badge tone="gray">Nofaol</Badge> : <Badge tone="green">Faol</Badge>;
}

export function Thumb({ src }: { src: unknown }) {
  if (typeof src !== "string" || !src) return <span className="inline-block size-8 rounded bg-[var(--mk-sunken)]" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" className="size-8 rounded object-cover ring-1 ring-[var(--mk-line)]" />;
}

/** uz / ru / en to'ldirilganligi. */
export function LangDots({ value }: { value: unknown }) {
  const v = (value ?? {}) as Partial<I18n>;
  return (
    <span className="inline-flex gap-1 text-[10px] uppercase">
      {(["uz", "ru", "en"] as const).map((l) => (
        <span key={l} className={v[l] ? "text-[var(--mk-success-fg)]" : "text-[var(--mk-fg-disabled)] line-through"}>
          {l}
        </span>
      ))}
    </span>
  );
}

export function I18nCell({ value, sub }: { value: unknown; sub?: unknown }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{tr(value) || "—"}</span>
      {sub ? <span className="truncate text-xs text-[var(--mk-fg-subtle)]">{String(sub)}</span> : null}
    </span>
  );
}

export function Money({ value, empty = "—" }: { value: unknown; empty?: string }) {
  return <span className="tabular-nums">{typeof value === "number" ? formatMoney(value) : empty}</span>;
}

export function InlineSwitch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <Switch checked={checked} onCheckedChange={onChange} label={label} />
    </span>
  );
}
