"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { IconButton, Button } from "./Button";
import { Icon } from "./icons";
import { useUiStrings } from "./strings";

type BaseProps = {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Footer actions (right aligned) */
  footer?: React.ReactNode;
  /** Prevent closing via Esc/backdrop (e.g. while saving or with unsaved changes → handle in onClose) */
  dismissible?: boolean;
  /** Element to focus on open (default: first focusable in body, else close button) */
  initialFocus?: React.RefObject<HTMLElement | null>;
  className?: string;
};

/** Native <dialog> controller: top layer, focus trap, inert background, Esc. */
function useNativeDialog(open: boolean, onClose: () => void, dismissible: boolean, initialFocus?: React.RefObject<HTMLElement | null>) {
  const ref = useRef<HTMLDialogElement>(null);
  const restore = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      restore.current = document.activeElement as HTMLElement | null;
      d.showModal();
      requestAnimationFrame(() => {
        if (initialFocus?.current) initialFocus.current.focus();
        else d.querySelector<HTMLElement>("[data-autofocus], [data-dialog-body] :is(input,select,textarea,button):not([disabled])")?.focus();
      });
    } else if (!open && d.open) {
      d.close();
      restore.current?.focus?.();
    }
  }, [open, initialFocus]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      if (dismissible) onClose();
    };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [onClose, dismissible]);
  const onBackdrop = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (dismissible && e.target === e.currentTarget) onClose();
  };
  return { ref, onBackdrop };
}

export type ModalProps = BaseProps & { size?: "sm" | "md" | "lg" | "xl" };

/** Centered modal dialog. */
export function Modal({ open, onClose, title, description, children, footer, dismissible = true, initialFocus, size = "md", className }: ModalProps) {
  const t = useUiStrings();
  const id = useId();
  const { ref, onBackdrop } = useNativeDialog(open, onClose, dismissible, initialFocus);
  const w = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size];
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      aria-describedby={description ? `${id}-d` : undefined}
      onClick={onBackdrop}
      className={cn("mk-dialog m-auto max-h-[min(88dvh,900px)] w-[calc(100%-2rem)] overflow-hidden rounded-panel border border-line bg-surface p-0 text-fg shadow-lg", w, className)}
    >
      {open ? (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
            <div className="min-w-0">
              <h2 id={`${id}-t`} className="text-lg font-semibold">
                {title}
              </h2>
              {description ? (
                <p id={`${id}-d`} className="mt-0.5 text-sm text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            {dismissible ? <IconButton icon="x" label={t.close} size="sm" onClick={onClose} className="-mr-1.5" /> : null}
          </header>
          <div data-dialog-body className="mk-scroll min-h-0 flex-1 overflow-auto px-5 pb-4">
            {children}
          </div>
          {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle bg-surface-2 px-5 py-3">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}

export type DrawerProps = BaseProps & { size?: "sm" | "md" | "lg" | "xl"; side?: "right" | "left"; headerExtra?: React.ReactNode };

/** Side panel — default for create/edit forms (keeps list context visible). */
export function Drawer({ open, onClose, title, description, children, footer, dismissible = true, initialFocus, size = "md", side = "right", headerExtra, className }: DrawerProps) {
  const t = useUiStrings();
  const id = useId();
  const { ref, onBackdrop } = useNativeDialog(open, onClose, dismissible, initialFocus);
  const w = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size];
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      aria-describedby={description ? `${id}-d` : undefined}
      onClick={onBackdrop}
      className={cn(
        "mk-drawer m-0 h-dvh max-h-dvh w-full max-w-full overflow-hidden border-line bg-surface p-0 text-fg shadow-lg",
        side === "right" ? "ml-auto border-l sm:rounded-l-panel" : "mk-drawer-left mr-auto border-r sm:rounded-r-panel",
        w,
        className,
      )}
    >
      {open ? (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
            <div className="min-w-0">
              <h2 id={`${id}-t`} className="truncate text-lg font-semibold">
                {title}
              </h2>
              {description ? (
                <p id={`${id}-d`} className="mt-0.5 text-sm text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {headerExtra}
              {dismissible ? <IconButton icon="x" label={t.close} size="sm" onClick={onClose} /> : null}
            </div>
          </header>
          <div data-dialog-body className="mk-scroll min-h-0 flex-1 overflow-auto px-5 py-4">
            {children}
          </div>
          {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}

export type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  /** May return a promise — dialog shows loading and closes on resolve */
  onConfirm: () => void | Promise<void>;
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  /** Require typing this text to enable confirm (destructive bulk ops) */
  typeToConfirm?: string;
};

/** Confirmation for destructive or irreversible actions. */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel, cancelLabel, tone = "danger", typeToConfirm }: ConfirmDialogProps) {
  const t = useUiStrings();
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const run = async () => {
    try {
      setBusy(true);
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!busy}
      size="sm"
      initialFocus={typeToConfirm ? undefined : cancelRef}
      title={
        <span className="flex items-center gap-2.5">
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", tone === "danger" ? "bg-danger-soft text-danger-fg" : "bg-primary-soft text-primary-soft-fg")}>
            <Icon name={tone === "danger" ? "alert" : "info"} size={16} />
          </span>
          {title}
        </span>
      }
      footer={
        <>
          <Button ref={cancelRef} onClick={onClose} disabled={busy}>
            {cancelLabel ?? t.cancel}
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} loading={busy} disabled={!!typeToConfirm && typed !== typeToConfirm} onClick={run}>
            {confirmLabel ?? (tone === "danger" ? t.delete : t.confirm)}
          </Button>
        </>
      }
    >
      {description ? <div className="text-sm text-muted">{description}</div> : null}
      {typeToConfirm ? (
        <input
          aria-label={typeToConfirm}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={typeToConfirm}
          className="mt-3 h-[var(--mk-h-md)] w-full rounded-md border border-line-strong bg-surface px-2.5 text-sm"
        />
      ) : null}
    </Modal>
  );
}
