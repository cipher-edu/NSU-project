"use client";

import { useCallback, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { controlBase, controlSizes, type ControlSize } from "./Input";
import { useField } from "./Field";
import { Icon } from "./icons";
import { useDismiss } from "./hooks";
import { useUiStrings } from "./strings";
import { formatDate, fromIsoDate, toIsoDate } from "./format";

export type DatePickerProps = {
  /** ISO date "YYYY-MM-DD" or null */
  value: string | null;
  onChange: (value: string | null) => void;
  min?: string;
  max?: string;
  size?: ControlSize;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  id?: string;
  className?: string;
};

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Simple date picker: button + calendar popover (grid keyboard: arrows, PgUp/PgDn, Home/End, Enter). */
export function DatePicker({ value, onChange, min, max, size = "md", placeholder, disabled, clearable = true, className, ...rest }: DatePickerProps) {
  const t = useUiStrings();
  const f = useField({ id: rest.id, disabled });
  const gridId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const selected = fromIsoDate(value);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<Date>(selected ?? new Date());
  const minD = fromIsoDate(min);
  const maxD = fromIsoDate(max);
  const close = useCallback(() => setOpen(false), []);
  useDismiss([wrap], open, close);

  const outOfRange = (d: Date) => (minD && d < minD) || (maxD && d > maxD);
  const openCal = () => {
    setFocus(selected ?? new Date());
    setOpen(true);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>("[data-focus=true]")?.focus());
  };
  const moveFocus = (d: Date) => {
    setFocus(d);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>("[data-focus=true]")?.focus());
  };
  const pick = (d: Date) => {
    if (outOfRange(d)) return;
    onChange(toIsoDate(d));
    setOpen(false);
    btn.current?.focus();
  };

  // Monday-first month grid
  const first = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const today = new Date();

  const onGridKey = (e: React.KeyboardEvent) => {
    const map: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => new Date(focus.getFullYear(), focus.getMonth() - 1, Math.min(focus.getDate(), 28)),
      PageDown: () => new Date(focus.getFullYear(), focus.getMonth() + 1, Math.min(focus.getDate(), 28)),
      Home: () => addDays(focus, -((focus.getDay() + 6) % 7)),
      End: () => addDays(focus, 6 - ((focus.getDay() + 6) % 7)),
    };
    if (map[e.key]) {
      e.preventDefault();
      moveFocus(map[e.key]());
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    }
  };

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <button
        ref={btn}
        type="button"
        {...f}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openCal())}
        className={cn(controlBase, controlSizes[size], "flex items-center gap-2 text-left", clearable && value && "pr-8")}
      >
        <Icon name="calendar" size={15} className="text-subtle" />
        <span className={cn("mk-num flex-1 truncate", !value && "text-subtle")}>{value ? formatDate(value) : (placeholder ?? t.pickDate)}</span>
      </button>
      {clearable && value && !f.disabled ? (
        <button type="button" aria-label={t.clear} onClick={() => onChange(null)} className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-subtle hover:bg-hover hover:text-fg">
          <Icon name="x" size={12} />
        </button>
      ) : null}
      {open ? (
        <div role="dialog" aria-label={t.pickDate} className="mk-pop absolute left-0 top-[calc(100%+4px)] z-[var(--mk-z-popover)] w-[17rem] rounded-xl border border-line bg-surface p-3 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label={t.prevMonth} onClick={() => moveFocus(new Date(focus.getFullYear(), focus.getMonth() - 1, 1))} className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover">
              <Icon name="chevronLeft" size={15} />
            </button>
            <span id={`${gridId}-label`} className="text-sm font-semibold" aria-live="polite">
              {t.months[focus.getMonth()]} {focus.getFullYear()}
            </span>
            <button type="button" aria-label={t.nextMonth} onClick={() => moveFocus(new Date(focus.getFullYear(), focus.getMonth() + 1, 1))} className="grid size-7 place-items-center rounded-md text-muted hover:bg-hover">
              <Icon name="chevronRight" size={15} />
            </button>
          </div>
          <div ref={grid} role="grid" aria-labelledby={`${gridId}-label`} onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5 text-center">
            {t.weekdaysShort.map((w) => (
              <span key={w} role="columnheader" className="py-1 text-2xs font-medium uppercase text-subtle">
                {w}
              </span>
            ))}
            {days.map((d) => {
              const inMonth = d.getMonth() === focus.getMonth();
              const isSel = selected && sameDay(d, selected);
              const isFocus = sameDay(d, focus);
              const dis = !!outOfRange(d);
              return (
                <button
                  key={d.toISOString()}
                  type="button"
                  role="gridcell"
                  tabIndex={isFocus ? 0 : -1}
                  data-focus={isFocus}
                  aria-selected={!!isSel}
                  aria-label={formatDate(d)}
                  disabled={dis}
                  onClick={() => pick(d)}
                  className={cn(
                    "mk-num mk-focus-inset grid h-8 place-items-center rounded-md text-sm transition-colors",
                    inMonth ? "text-fg" : "text-disabled",
                    !isSel && "hover:bg-hover",
                    sameDay(d, today) && !isSel && "font-semibold text-primary ring-1 ring-inset ring-line-strong",
                    isSel && "bg-primary font-semibold text-primary-fg",
                    dis && "cursor-not-allowed opacity-40",
                  )}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between border-t border-line pt-2">
            <button type="button" className="text-sm font-medium text-link hover:underline" onClick={() => pick(new Date())}>
              {t.today}
            </button>
            {clearable && value ? (
              <button type="button" className="text-sm text-muted hover:underline" onClick={() => (onChange(null), setOpen(false))}>
                {t.clear}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
