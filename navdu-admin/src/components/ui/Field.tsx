"use client";

import { createContext, useContext, useId } from "react";
import { cn } from "./cn";
import { useUiStrings } from "./strings";

type FieldCtx = { id: string; describedBy?: string; invalid: boolean; required?: boolean; disabled?: boolean };
const FieldContext = createContext<FieldCtx | null>(null);

/** Controls inside <FieldRow> pick up id / aria-describedby / aria-invalid automatically. */
export function useField(props: { id?: string; "aria-describedby"?: string; "aria-invalid"?: React.AriaAttributes["aria-invalid"]; required?: boolean; disabled?: boolean }) {
  const ctx = useContext(FieldContext);
  const own = props["aria-describedby"];
  return {
    id: props.id ?? ctx?.id,
    "aria-describedby": [ctx?.describedBy, own].filter(Boolean).join(" ") || undefined,
    "aria-invalid": props["aria-invalid"] ?? (ctx?.invalid ? true : undefined),
    required: props.required ?? ctx?.required,
    disabled: props.disabled ?? ctx?.disabled,
  };
}

export type FieldRowProps = {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  /** "top" (default) or "side" (label column on the left when the field is ≥ 520px wide — container query) */
  layout?: "top" | "side";
  /** Override generated id (for the control). */
  id?: string;
  /** Extra element at the right of the label row (e.g. counter, link) */
  labelAside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

/** Label + control + hint/error, wired for a11y. */
export function FieldRow({ label, hint, error, required, optional, disabled, layout = "top", id, labelAside, className, children }: FieldRowProps) {
  const t = useUiStrings();
  const auto = useId();
  const fid = id ?? `f${auto}`;
  const hintId = hint ? `${fid}-hint` : undefined;
  const errId = error ? `${fid}-err` : undefined;
  const describedBy = [errId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <FieldContext.Provider value={{ id: fid, describedBy, invalid: !!error, required, disabled }}>
      <div className={cn(layout === "side" && "@container", className)}>
      <div className={layout === "side" ? "grid gap-1.5 @[520px]:grid-cols-[minmax(120px,32%)_1fr] @[520px]:items-start @[520px]:gap-4" : "flex flex-col gap-1.5"}>
        <div className={cn("flex items-center justify-between gap-2", layout === "side" && "@[520px]:min-h-[var(--mk-h-md)]")}>
          <label htmlFor={fid} className={cn("text-sm font-medium text-fg", disabled && "text-disabled")}>
            {label}
            {required ? (
              <span className="ml-0.5 text-danger" aria-hidden>
                *
              </span>
            ) : null}
            {required ? <span className="sr-only"> ({t.required})</span> : null}
            {optional ? <span className="ml-1.5 text-xs font-normal text-subtle">({t.optional})</span> : null}
          </label>
          {labelAside}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          {children}
          {error ? (
            <p id={errId} className="flex items-center gap-1 text-xs font-medium text-danger-fg">
              {error}
            </p>
          ) : null}
          {hint ? (
            <p id={hintId} className="text-xs text-subtle">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
      </div>
    </FieldContext.Provider>
  );
}

/** Group of fields with a heading — a form "card section". */
export function FormSection({
  title,
  description,
  actions,
  children,
  columns = 1,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** 1 | 2 | 3 grid columns for fields (collapses to 1 on mobile) */
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  const cols = columns === 3 ? "md:grid-cols-3" : columns === 2 ? "md:grid-cols-2" : "";
  return (
    <section className={cn("rounded-panel border border-line bg-surface p-4 md:p-5", className)}>
      {title || actions ? (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title ? <h3 className="text-base font-semibold text-fg">{title}</h3> : null}
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className={cn("grid gap-4", cols)}>{children}</div>
    </section>
  );
}

/** Sticky form footer with actions (Save / Cancel). */
export function FormActions({ children, className, sticky }: { children: React.ReactNode; className?: string; sticky?: boolean }) {
  return (
    <div className={cn("flex items-center justify-end gap-2 pt-2", sticky && "sticky bottom-0 -mx-4 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur", className)}>
      {children}
    </div>
  );
}
