"use client";

import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { cn } from "./cn";
import { useField } from "./Field";
import { Icon, type IconName } from "./icons";
import { useUiStrings } from "./strings";
import { formatNumber, parseMoney } from "./format";

export type ControlSize = "sm" | "md" | "lg";

/** Shared look of text-like controls. */
export const controlBase =
  "w-full min-w-0 rounded-md border border-line-strong bg-surface text-fg placeholder:text-subtle transition-[border-color,box-shadow] duration-[var(--mk-dur-fast)] " +
  "hover:border-[color-mix(in_srgb,var(--mk-line-strong),var(--mk-fg)_18%)] " +
  "focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger/25 " +
  "disabled:cursor-not-allowed disabled:bg-sunken disabled:text-disabled [&:is(input,textarea):read-only]:bg-surface-2";

export const controlSizes: Record<ControlSize, string> = {
  sm: "h-[var(--mk-h-sm)] px-2 text-sm",
  md: "h-[var(--mk-h-md)] px-2.5 text-sm",
  lg: "h-[var(--mk-h-lg)] px-3 text-base",
};

export type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> & {
  size?: ControlSize;
  iconLeft?: IconName;
  /** Text/element shown inside the right edge (unit, kbd, clear button) */
  suffix?: React.ReactNode;
  prefix?: React.ReactNode;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ size = "md", iconLeft, suffix, prefix, className, ...props }, ref) {
  const f = useField(props);
  const hasL = !!iconLeft || !!prefix;
  const input = (
    <input
      ref={ref}
      {...props}
      {...f}
      className={cn(controlBase, controlSizes[size], hasL && (iconLeft ? "pl-8" : "pl-9"), suffix != null && "pr-12", !hasL && suffix == null && className)}
    />
  );
  if (!hasL && suffix == null) return input;
  return (
    <div className={cn("relative flex items-center", className)}>
      {iconLeft ? <Icon name={iconLeft} size={15} className="pointer-events-none absolute left-2.5 text-subtle" /> : null}
      {prefix ? <span className="pointer-events-none absolute left-2.5 text-sm text-subtle">{prefix}</span> : null}
      {input}
      {suffix != null ? <span className="absolute right-2 flex items-center gap-1 text-sm text-subtle">{suffix}</span> : null}
    </div>
  );
});

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { autoGrow?: boolean };

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, rows = 3, autoGrow, onInput, ...props }, ref) {
  const f = useField(props);
  return (
    <textarea
      ref={ref}
      rows={rows}
      {...props}
      {...f}
      onInput={(e) => {
        if (autoGrow) {
          const el = e.currentTarget;
          el.style.height = "auto";
          el.style.height = `${el.scrollHeight + 2}px`;
        }
        onInput?.(e);
      }}
      className={cn(controlBase, "min-h-[72px] px-2.5 py-1.5 text-sm leading-5", className)}
    />
  );
});

export type SelectOption = { value: string; label: string; disabled?: boolean };
export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  size?: ControlSize;
  options: SelectOption[];
  placeholder?: string;
};

/** Native select (best for a11y + mobile). For long lists use <Combobox>. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ size = "md", options, placeholder, className, ...props }, ref) {
  const f = useField(props);
  return (
    <div className={cn("relative", className)}>
      <select ref={ref} {...props} {...f} className={cn(controlBase, controlSizes[size], "appearance-none pr-8")}>
        {placeholder != null ? (
          <option value="" disabled={props.required}>
            {placeholder}
          </option>
        ) : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-subtle" />
    </div>
  );
});

type NumberBase = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "size" | "type" | "defaultValue" | "min" | "max" | "step"> & {
  value: number | null;
  onChange: (value: number | null) => void;
  size?: ControlSize;
};

/** Integer input with grouping ("12 000") and optional stepper. */
export function NumberInput({ value, onChange, min, max, step = 1, size = "md", stepper = true, suffix, className, ...props }: NumberBase & { stepper?: boolean; suffix?: React.ReactNode; min?: number; max?: number; step?: number }) {
  const t = useUiStrings();
  const f = useField(props);
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const display = formatNumber(value);

  // Restore caret after re-format: keep the same count of digits left of caret.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || caret.current == null || document.activeElement !== el) return;
    let digits = caret.current;
    let pos = 0;
    while (pos < display.length && digits > 0) {
      if (/\d/.test(display[pos])) digits--;
      pos++;
    }
    el.setSelectionRange(pos, pos);
    caret.current = null;
  }, [display]);

  const bump = (dir: 1 | -1) => onChange(clamp((value ?? 0) + dir * step));

  return (
    <div className={cn("relative flex items-center", className)}>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        {...props}
        {...f}
        role="spinbutton"
        aria-valuenow={value ?? undefined}
        aria-valuemin={min}
        aria-valuemax={max}
        value={display}
        onChange={(e) => {
          const el = e.currentTarget;
          caret.current = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, "").length;
          const n = parseMoney(el.value);
          onChange(n == null ? null : n);
        }}
        onBlur={(e) => {
          if (value != null && clamp(value) !== value) onChange(clamp(value));
          props.onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
          e.preventDefault();
          bump(1);
        }
          else if (e.key === "ArrowDown") {
          e.preventDefault();
          bump(-1);
        }
          props.onKeyDown?.(e);
        }}
        className={cn(controlBase, controlSizes[size], "mk-num text-right", stepper ? "pr-[4.25rem]" : suffix ? "pr-12" : "")}
      />
      <span className="absolute right-1 flex items-center gap-0.5">
        {suffix ? <span className="px-1 text-sm text-subtle">{suffix}</span> : null}
        {stepper ? (
          <>
            <button type="button" tabIndex={-1} aria-label={t.decrease} disabled={f.disabled} onClick={() => bump(-1)} className="grid size-6 place-items-center rounded-xs text-muted hover:bg-hover">
              <Icon name="minus" size={13} />
            </button>
            <button type="button" tabIndex={-1} aria-label={t.increase} disabled={f.disabled} onClick={() => bump(1)} className="grid size-6 place-items-center rounded-xs text-muted hover:bg-hover">
              <Icon name="plus" size={13} />
            </button>
          </>
        ) : null}
      </span>
    </div>
  );
}

/** So'm amount: integer, formatted "12 000", currency suffix. */
export function MoneyInput(props: NumberBase & { min?: number; max?: number }) {
  const t = useUiStrings();
  return <NumberInput min={0} step={1000} {...props} stepper={false} suffix={t.currency} />;
}

/** Search field with leading icon and clear button. */
export function SearchInput({ value, onChange, placeholder, size = "md", className, shortcut, ...rest }: Omit<InputProps, "value" | "onChange"> & { value: string; onChange: (v: string) => void; shortcut?: React.ReactNode }) {
  const t = useUiStrings();
  const [focused, setFocused] = useState(false);
  return (
    <Input
      {...rest}
      type="search"
      size={size}
      iconLeft="search"
      value={value}
      placeholder={placeholder ?? t.search}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && value) {
          e.preventDefault();
          onChange("");
        }
      }}
      className={className}
      suffix={
        value ? (
          <button type="button" aria-label={t.clear} onClick={() => onChange("")} className="pointer-events-auto grid size-5 place-items-center rounded-full text-subtle hover:bg-hover hover:text-fg">
            <Icon name="x" size={12} />
          </button>
        ) : !focused && shortcut ? (
          shortcut
        ) : undefined
      }
    />
  );
}
