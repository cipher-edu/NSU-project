"use client";
/**
 * VAQTINCHALIK minimal UI primitivlar — D1 `src/components/ui` tayyor bo'lgach shu fayl o'rniga
 * D1 komponentlari import qilinadi va bu fayl o'chiriladi. Faqat D2 komponentlari ichida ishlatiladi.
 */
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";

import { useToast } from "@/components/ui";
import { cx } from "./cx";
export { cx };

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
export function Button({
  variant = "secondary",
  size = "md",
  loading,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md"; loading?: boolean }) {
  const v: Record<BtnVariant, string> = {
    primary: "bg-[var(--mk-primary)] text-[var(--mk-primary-fg)] hover:bg-[var(--mk-primary-hover)] border-transparent",
    secondary: "bg-[var(--mk-surface)] text-[var(--mk-fg)] hover:bg-[var(--mk-hover)] border-[var(--mk-line-strong)]",
    ghost: "bg-transparent text-[var(--mk-fg-muted)] hover:bg-[var(--mk-hover)] border-transparent",
    danger: "bg-[var(--mk-danger)] text-white hover:bg-[var(--mk-danger-hover)] border-transparent",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-[var(--mk-radius-sm)] border font-medium whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--mk-ring)]",
        size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-[13px]",
        v[variant],
        className,
      )}
    >
      {loading && <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export const inputCls =
  "h-8 w-full rounded-[var(--mk-radius-sm)] border border-[var(--mk-line-strong)] bg-[var(--mk-surface)] px-2 text-[13px] text-[var(--mk-fg)] placeholder:text-[var(--mk-fg-subtle)] focus:border-[var(--mk-ring)] focus:outline-none focus:ring-1 focus:ring-[var(--mk-ring)] aria-[invalid=true]:border-[var(--mk-danger)]";

export function Field({
  label,
  error,
  help,
  required,
  htmlFor,
  children,
}: {
  label: string;
  error?: string;
  help?: string;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-medium text-[var(--mk-fg-muted)]">
        {label}
        {required && <span className="ml-0.5 text-[var(--mk-danger)]">*</span>}
      </label>
      {children}
      {error ? <p className="text-xs text-[var(--mk-danger-fg)]">{error}</p> : help ? <p className="text-xs text-[var(--mk-fg-subtle)]">{help}</p> : null}
    </div>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cx(
        "relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
        checked ? "bg-[var(--mk-primary)]" : "bg-[var(--mk-line-strong)]",
      )}
    >
      <span className={cx("inline-block size-3.5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-4" : "translate-x-0.5")} />
    </button>
  );
}

export type Tone = "blue" | "violet" | "amber" | "teal" | "green" | "gray" | "red";
export function Badge({ tone = "gray", children, strike }: { tone?: Tone; children: ReactNode; strike?: boolean }) {
  const t: Record<Tone, string> = {
    blue: "bg-[var(--mk-info-soft)] text-[var(--mk-info-fg)] ring-[var(--mk-info-line)]",
    violet: "bg-[var(--mk-violet-soft)] text-[var(--mk-violet-fg)] ring-[var(--mk-violet-line)]",
    amber: "bg-[var(--mk-warning-soft)] text-[var(--mk-warning-fg)] ring-[var(--mk-warning-line)]",
    teal: "bg-[var(--mk-primary-soft)] text-[var(--mk-primary-soft-fg)] ring-[var(--mk-line)]",
    green: "bg-[var(--mk-success-soft)] text-[var(--mk-success-fg)] ring-[var(--mk-success-line)]",
    gray: "bg-[var(--mk-neutral-soft)] text-[var(--mk-neutral-fg)] ring-[var(--mk-neutral-line)]",
    red: "bg-[var(--mk-danger-soft)] text-[var(--mk-danger-fg)] ring-[var(--mk-danger-line)]",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", t[tone], strike && "line-through")}>
      {children}
    </span>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  width = 560,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="absolute inset-0 bg-[var(--mk-overlay)]" onClick={onClose} />
      <aside role="dialog" aria-modal="true" className="relative flex h-full max-w-full flex-col bg-[var(--mk-surface)] text-[var(--mk-fg)] shadow-[var(--mk-shadow-lg)]" style={{ width }}>
        <header className="flex h-12 items-center justify-between border-b border-[var(--mk-line)] px-4">
          <h2 className="text-sm font-semibold text-[var(--mk-fg)]">{title}</h2>
          <button type="button" aria-label="Yopish" onClick={onClose} className="rounded p-1 text-[var(--mk-fg-subtle)] hover:bg-[var(--mk-hover)]">
            ✕
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-[var(--mk-line)] px-4 py-2.5">{footer}</footer>}
      </aside>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Tasdiqlash",
  cancelLabel = "Orqaga",
  tone = "primary",
  onConfirm,
  onCancel,
  children,
  confirmDisabled,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  tone?: "primary" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--mk-overlay)] p-4">
      <div role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-[var(--mk-radius-lg)] bg-[var(--mk-surface)] p-4 shadow-[var(--mk-shadow-lg)]">
        <h3 className="text-sm font-semibold text-[var(--mk-fg)]">{title}</h3>
        {body && <div className="mt-2 text-[13px] text-[var(--mk-fg-muted)]">{body}</div>}
        {children}
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onCancel} autoFocus={tone === "danger"}>{cancelLabel}</Button>
          <Button variant={tone} onClick={onConfirm} disabled={confirmDisabled} autoFocus={tone !== "danger"}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded bg-[var(--mk-sunken)]", className)} />;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <p className="text-sm font-medium text-[var(--mk-fg)]">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-[var(--mk-fg-subtle)]">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/* ---- Toast (global, minimal) ---- */
type ToastItem = { id: number; kind: "success" | "error" | "info"; text: string };
const listeners = new Set<(t: ToastItem) => void>();
let seq = 0;
function push(kind: ToastItem["kind"], text: string) {
  const t = { id: ++seq, kind, text };
  listeners.forEach((l) => l(t));
}
export const toast = {
  success: (t: string) => push("success", t),
  error: (t: string) => push("error", t),
  info: (t: string) => push("info", t),
};
/** D1 ToastProvider'ga ko'prik: global `toast.*` chaqiruvlarini D1 toastiga uzatadi. (admin)/template.tsx da o'rnatilgan. */
export function ToastBridge() {
  const api = useToast();
  useEffect(() => {
    const l = (t: ToastItem) => {
      if (t.kind === "success") api.success(t.text);
      else if (t.kind === "error") api.error(t.text);
      else api.toast({ title: t.text, tone: "info" });
    };
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, [api]);
  return null;
}

/** Yumaloq panel: sarlavha chizig'i + o'ngda kichik konturli "pill" amal (TAMU uslubi). */
export function Panel({
  title,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] shadow-[var(--mk-shadow-xs)]", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
          <h2 className="text-[13px] font-semibold text-[var(--mk-fg)]">{title}</h2>
          {action}
        </header>
      )}
      <div className={cx("px-4 pb-4", !title && !action && "pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function PillButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex h-6 items-center gap-1 rounded-full border border-[var(--mk-line-strong)] px-2.5 text-[11px] font-medium text-[var(--mk-fg-muted)] hover:bg-[var(--mk-hover)] hover:text-[var(--mk-fg)]",
        className,
      )}
    />
  );
}
