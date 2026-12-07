"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { cn } from "./cn";
import { controlBase, controlSizes, type ControlSize } from "./Input";
import { useField } from "./Field";
import { Icon } from "./icons";
import { useDismiss } from "./hooks";
import { useUiStrings } from "./strings";

export type ComboOption = { value: string; label: string; hint?: string; disabled?: boolean };

export type ComboboxProps = {
  options: ComboOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  size?: ControlSize;
  clearable?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Custom filter; default: case-insensitive substring on label + hint */
  filter?: (o: ComboOption, q: string) => boolean;
  emptyText?: string;
  "aria-label"?: string;
};

/** Searchable single select (ARIA combobox pattern, editable input + listbox). */
export function Combobox({ options, value, onChange, placeholder, size = "md", clearable = true, disabled, className, filter, emptyText, ...rest }: ComboboxProps) {
  const t = useUiStrings();
  const f = useField({ id: rest.id, disabled });
  const listId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.value === value) ?? null;

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => (filter ? filter(o, q) : `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)));
  }, [options, query, filter]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);
  useDismiss([wrap], open, close);

  const pick = (o: ComboOption) => {
    if (o.disabled) return;
    onChange(o.value);
    close();
    input.current?.focus();
  };

  const move = (d: number) => {
    if (!items.length) return;
    let i = active;
    for (let k = 0; k < items.length; k++) {
      i = (i + d + items.length) % items.length;
      if (!items[i].disabled) break;
    }
    setActive(i);
    document.getElementById(`${listId}-${i}`)?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      if (open && items[active]) {
        e.preventDefault();
        pick(items[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        close();
      }
    } else if (e.key === "Tab") {
      close();
    }
  };

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <input
        ref={input}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && items[active] ? `${listId}-${active}` : undefined}
        aria-label={rest["aria-label"]}
        {...f}
        autoComplete="off"
        value={open ? query : (selected?.label ?? "")}
        placeholder={open && selected ? selected.label : (placeholder ?? t.selectPlaceholder)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => {
          const i = items.findIndex((o) => o.value === value);
          setActive(i >= 0 ? i : 0);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={cn(controlBase, controlSizes[size], "pr-14")}
      />
      <span className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        {clearable && value && !f.disabled ? (
          <button type="button" aria-label={t.clear} onClick={() => (onChange(null), input.current?.focus())} className="grid size-5 place-items-center rounded-full text-subtle hover:bg-hover hover:text-fg">
            <Icon name="x" size={12} />
          </button>
        ) : null}
        <Icon name="chevronsUpDown" size={14} className="pointer-events-none mr-1 text-subtle" />
      </span>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="mk-pop mk-scroll absolute left-0 right-0 top-[calc(100%+4px)] z-[var(--mk-z-popover)] max-h-64 overflow-auto rounded-lg border border-line bg-surface p-1 shadow-md"
        >
          {items.length === 0 ? <li className="px-2.5 py-2 text-sm text-subtle">{emptyText ?? t.noResults}</li> : null}
          {items.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              onMouseMove={() => active !== i && setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm",
                i === active && "bg-hover",
                o.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint ? <span className="text-xs text-subtle">{o.hint}</span> : null}
              {o.value === value ? <Icon name="check" size={14} className="text-primary" /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
