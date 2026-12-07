"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "./cn";
import { Icon } from "./icons";
import { useUiStrings } from "./strings";

export type ToastTone = "neutral" | "success" | "warning" | "danger" | "info";
export type ToastInput = {
  title: React.ReactNode;
  description?: React.ReactNode;
  tone?: ToastTone;
  /** ms; 0 = sticky. Default 4500 (danger: 8000) */
  duration?: number;
  action?: { label: string; onClick: () => void };
};
type ToastItem = ToastInput & { id: number };

type ToastApi = {
  toast: (t: ToastInput) => number;
  success: (title: React.ReactNode, description?: React.ReactNode) => number;
  error: (title: React.ReactNode, description?: React.ReactNode) => number;
  dismiss: (id: number) => void;
};

const Ctx = createContext<ToastApi | null>(null);

/** Use inside <ToastProvider> (mounted by the admin shell). */
export function useToast(): ToastApi {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used within <ToastProvider>");
  return c;
}

const toneIcon = { neutral: "info", success: "checkCircle", warning: "alert", danger: "xCircle", info: "info" } as const;
const toneCls = { neutral: "text-muted", success: "text-success", warning: "text-warning", danger: "text-danger", info: "text-info" } as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useUiStrings();
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setItems((xs) => xs.filter((x) => x.id !== id));
    const tm = timers.current.get(id);
    if (tm) clearTimeout(tm);
    timers.current.delete(id);
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-4), { ...input, id }]);
      const dur = input.duration ?? (input.tone === "danger" ? 8000 : 4500);
      if (dur > 0) timers.current.set(id, setTimeout(() => dismiss(id), dur));
      return id;
    },
    [dismiss],
  );

  // Toast region is a manual popover so it renders in the top layer above open <dialog>s.
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = region.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover(); // re-show to move above the latest dialog
    } catch {
      /* unsupported */
    }
  }, [items]);

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      dismiss,
      success: (title, description) => toast({ title, description, tone: "success" }),
      error: (title, description) => toast({ title, description, tone: "danger" }),
    }),
    [toast, dismiss],
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <div ref={region} popover="manual" aria-live="polite" aria-relevant="additions" className="pointer-events-none fixed inset-auto bottom-4 right-4 m-0 overflow-visible border-0 bg-transparent p-0 z-[var(--mk-z-toast)] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        {items.map((it) => {
          const tone = it.tone ?? "neutral";
          return (
            <div key={it.id} role={tone === "danger" ? "alert" : "status"} className="mk-toast pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg">
              <Icon name={toneIcon[tone]} size={18} className={cn("mt-0.5", toneCls[tone])} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-fg">{it.title}</p>
                {it.description ? <p className="mt-0.5 text-sm text-muted">{it.description}</p> : null}
                {it.action ? (
                  <button
                    type="button"
                    className="mt-1.5 text-sm font-medium text-link hover:underline"
                    onClick={() => {
                      it.action!.onClick();
                      dismiss(it.id);
                    }}
                  >
                    {it.action.label}
                  </button>
                ) : null}
              </div>
              <button type="button" aria-label={t.close} onClick={() => dismiss(it.id)} className="grid size-6 place-items-center rounded-md text-subtle hover:bg-hover hover:text-fg">
                <Icon name="x" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
