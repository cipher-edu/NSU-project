"use client";

import { forwardRef, useEffect, useId, useRef } from "react";
import { cn } from "./cn";
import { useField } from "./Field";

export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & {
  label?: React.ReactNode;
  description?: React.ReactNode;
  indeterminate?: boolean;
};

const box =
  "peer relative size-4 shrink-0 cursor-pointer appearance-none rounded-xs border border-line-strong bg-surface transition-colors " +
  "checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary " +
  "disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Native checkbox, styled. Supports indeterminate (table "select all"). */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, indeterminate, className, ...props }, ref) {
  const inner = useRef<HTMLInputElement | null>(null);
  const f = useField(props);
  const auto = useId();
  const id = f.id ?? `cb${auto}`;
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  const control = (
    <span className="relative inline-flex size-4 shrink-0">
      <input
        ref={(el) => {
          inner.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        type="checkbox"
        {...props}
        {...f}
        id={id}
        className={box}
      />
      <svg viewBox="0 0 16 16" className="pointer-events-none absolute inset-0 hidden text-primary-fg peer-checked:block peer-indeterminate:hidden" aria-hidden>
        <path d="m4 8.5 2.5 2.5L12 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <svg viewBox="0 0 16 16" className="pointer-events-none absolute inset-0 hidden text-primary-fg peer-indeterminate:block" aria-hidden>
        <path d="M4.5 8h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
  if (!label) return <span className={cn("inline-flex", className)}>{control}</span>;
  return (
    <label htmlFor={id} className={cn("inline-flex cursor-pointer items-start gap-2 text-sm text-fg", props.disabled && "cursor-not-allowed opacity-60", className)}>
      <span className="mt-0.5">{control}</span>
      <span>
        <span className="block">{label}</span>
        {description ? <span className="block text-xs text-subtle">{description}</span> : null}
      </span>
    </label>
  );
});

export type SwitchProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "value"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  size?: "sm" | "md";
};

/** Toggle switch (role="switch"). */
export function Switch({ checked, onCheckedChange, label, description, size = "md", className, disabled, ...rest }: SwitchProps) {
  const f = useField({ ...rest, disabled });
  const auto = useId();
  const id = f.id ?? `sw${auto}`;
  const track = size === "sm" ? "h-4 w-7" : "h-5 w-9";
  const knob = size === "sm" ? "size-3 data-[on=true]:translate-x-3" : "size-4 data-[on=true]:translate-x-4";
  const btn = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      id={id}
      disabled={f.disabled}
      aria-describedby={f["aria-describedby"]}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-[var(--mk-dur-base)] disabled:cursor-not-allowed disabled:opacity-50",
        track,
        checked ? "bg-primary" : "bg-line-strong",
      )}
      {...rest}
    >
      <span data-on={checked} className={cn("rounded-full bg-white shadow-sm transition-transform duration-[var(--mk-dur-base)]", knob)} />
    </button>
  );
  if (!label) return <span className={className}>{btn}</span>;
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <label htmlFor={id} className="cursor-pointer text-sm text-fg">
        <span className="block">{label}</span>
        {description ? <span className="block text-xs text-subtle">{description}</span> : null}
      </label>
      {btn}
    </div>
  );
}

export type RadioOption = { value: string; label: React.ReactNode; description?: React.ReactNode; disabled?: boolean };

/** Radio group (native radios, arrow keys work natively). */
export function RadioGroup({
  name,
  value,
  onChange,
  options,
  orientation = "vertical",
  variant = "default",
  label,
  className,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  orientation?: "vertical" | "horizontal";
  /** "cards" = bordered tiles; "segmented" = pill segmented control */
  variant?: "default" | "cards" | "segmented";
  label?: string;
  className?: string;
}) {
  if (variant === "segmented") {
    return (
      <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-full border border-line bg-sunken p-0.5", className)}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "relative cursor-pointer rounded-full px-3 py-1 text-sm font-medium text-muted transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
              value === o.value && "bg-surface text-fg shadow-xs",
              o.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input type="radio" className="sr-only" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex gap-2", orientation === "vertical" ? "flex-col" : "flex-row flex-wrap gap-4", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "flex cursor-pointer items-start gap-2 text-sm text-fg",
            variant === "cards" && "rounded-lg border border-line p-3 hover:bg-hover has-[:checked]:border-primary has-[:checked]:bg-selected",
            o.disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
            className="mt-0.5 size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-line-strong bg-surface transition-[border] checked:border-[5px] checked:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <span>
            <span className="block">{o.label}</span>
            {o.description ? <span className="block text-xs text-subtle">{o.description}</span> : null}
          </span>
        </label>
      ))}
    </div>
  );
}
