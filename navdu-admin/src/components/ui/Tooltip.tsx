"use client";

import { cloneElement, isValidElement, useId, useRef, useState } from "react";
import { cn } from "./cn";

/**
 * Tooltip for supplementary text on hover/focus. Child must be a focusable element accepting aria-describedby.
 * Never put essential info only in a tooltip (not available on touch).
 */
export function Tooltip({ content, children, side = "top", delay = 350 }: { content: React.ReactNode; children: React.ReactElement<Record<string, unknown>>; side?: "top" | "bottom" | "left" | "right"; delay?: number }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(false);
  };
  const pos = {
    top: "bottom-full left-1/2 mb-1.5 -translate-x-1/2",
    bottom: "top-full left-1/2 mt-1.5 -translate-x-1/2",
    left: "right-full top-1/2 mr-1.5 -translate-y-1/2",
    right: "left-full top-1/2 ml-1.5 -translate-y-1/2",
  }[side];
  const child = isValidElement(children) ? cloneElement(children, { "aria-describedby": open ? id : undefined }) : children;
  return (
    <span
      className="relative inline-flex"
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => e.key === "Escape" && hide()}
    >
      {child}
      {open ? (
        <span
          id={id}
          role="tooltip"
          className={cn(
            "mk-pop pointer-events-none absolute z-[var(--mk-z-tooltip)] w-max max-w-64 rounded-md bg-[var(--mk-stone-900)] px-2 py-1 text-xs font-medium text-white shadow-md dark:bg-[var(--mk-stone-100)] dark:text-[var(--mk-stone-900)]",
            pos,
          )}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
