"use client";

import Link from "next/link";
import { useCallback, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { Icon, type IconName } from "./icons";
import { useDismiss } from "./hooks";

export type MenuItem =
  | { type?: "item"; id: string; label: React.ReactNode; icon?: IconName; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean; shortcut?: string; checked?: boolean }
  | { type: "separator"; id: string }
  | { type: "label"; id: string; label: React.ReactNode };

export type DropdownMenuProps = {
  /** Render-prop trigger: spread props onto your button */
  trigger: (props: { ref: React.Ref<HTMLButtonElement>; onClick: () => void; onKeyDown: (e: React.KeyboardEvent) => void; "aria-haspopup": "menu"; "aria-expanded": boolean; "aria-controls": string }) => React.ReactNode;
  items: MenuItem[];
  align?: "start" | "end";
  side?: "bottom" | "top";
  /** Header slot above items (e.g. user info) */
  header?: React.ReactNode;
  className?: string;
  minWidth?: number;
};

/** Dropdown menu (ARIA menu pattern: ↑/↓/Home/End/typeahead, Esc, Tab closes). */
export function DropdownMenu({ trigger, items, align = "start", side = "bottom", header, className, minWidth = 200 }: DropdownMenuProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss([wrap], open, close);

  const focusables = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? []);
  const focusAt = (i: number) => {
    const els = focusables();
    if (els.length) els[(i + els.length) % els.length].focus();
  };
  const openMenu = (at: "first" | "last" = "first") => {
    setOpen(true);
    requestAnimationFrame(() => focusAt(at === "first" ? 0 : -1));
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const els = focusables();
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
          e.preventDefault();
          focusAt(i + 1);
        }
    else if (e.key === "ArrowUp") {
          e.preventDefault();
          focusAt(i - 1);
        }
    else if (e.key === "Home") {
          e.preventDefault();
          focusAt(0);
        }
    else if (e.key === "End") {
          e.preventDefault();
          focusAt(-1);
        }
    else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          btn.current?.focus();
        }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const k = e.key.toLowerCase();
      const n = els.findIndex((el, j) => j > i && el.textContent?.trim().toLowerCase().startsWith(k));
      const m = n >= 0 ? n : els.findIndex((el) => el.textContent?.trim().toLowerCase().startsWith(k));
      if (m >= 0) els[m].focus();
    }
  };

  const select = (it: Extract<MenuItem, { id: string; label: React.ReactNode }> & { onSelect?: () => void; disabled?: boolean }) => {
    if (it.disabled) return;
    setOpen(false);
    btn.current?.focus();
    it.onSelect?.();
  };

  return (
    <div ref={wrap} className={cn("relative inline-flex", className)}>
      {trigger({
        ref: btn,
        onClick: () => (open ? setOpen(false) : openMenu()),
        onKeyDown: (e) => {
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openMenu();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            openMenu("last");
          }
        },
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": id,
      })}
      {open ? (
        <div
          ref={menu}
          id={id}
          role="menu"
          onKeyDown={onMenuKey}
          style={{ minWidth }}
          className={cn(
            "mk-pop absolute z-[var(--mk-z-dropdown)] rounded-xl border border-line bg-surface p-1 shadow-md",
            side === "bottom" ? "top-[calc(100%+4px)]" : "bottom-[calc(100%+4px)]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {header ? <div className="border-b border-line-subtle px-2.5 pb-2 pt-1.5">{header}</div> : null}
          {items.map((it) => {
            if (it.type === "separator") return <div key={it.id} role="separator" className="my-1 h-px bg-line-subtle" />;
            if (it.type === "label")
              return (
                <div key={it.id} className="px-2.5 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wider text-subtle">
                  {it.label}
                </div>
              );
            const cls = cn(
              "mk-focus-inset flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none hover:bg-hover focus-visible:bg-hover",
              it.danger ? "text-danger-fg" : "text-fg",
              it.disabled && "cursor-not-allowed opacity-45",
            );
            const inner = (
              <>
                {it.checked !== undefined ? (
                  <Icon name="check" size={14} className={cn(!it.checked && "invisible")} />
                ) : it.icon ? (
                  <Icon name={it.icon} size={15} className={it.danger ? "" : "text-muted"} />
                ) : null}
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.shortcut ? <span className="text-xs text-subtle">{it.shortcut}</span> : null}
              </>
            );
            const role = it.checked !== undefined ? "menuitemcheckbox" : "menuitem";
            return it.href ? (
              it.href.startsWith("/") ? (
                <Link key={it.id} href={it.href} role={role} tabIndex={-1} aria-disabled={it.disabled || undefined} className={cls} onClick={() => setOpen(false)}>
                  {inner}
                </Link>
              ) : (
                <a key={it.id} href={it.href} role={role} tabIndex={-1} aria-disabled={it.disabled || undefined} className={cls} onClick={() => setOpen(false)}>
                  {inner}
                </a>
              )
            ) : (
              <button
                key={it.id}
                type="button"
                role={role}
                aria-checked={it.checked}
                tabIndex={-1}
                aria-disabled={it.disabled || undefined}
                className={cls}
                onClick={() => select(it)}
              >
                {inner}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
