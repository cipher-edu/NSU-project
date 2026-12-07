"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";
import { Icon } from "./icons";
import { Button } from "./Button";
import { useUiStrings } from "./strings";

export type FileDropProps = {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** Max size in bytes; bigger files are passed to onReject */
  maxSize?: number;
  onReject?: (files: File[]) => void;
  disabled?: boolean;
  hint?: React.ReactNode;
  className?: string;
  compact?: boolean;
};

/** Drag & drop zone + file picker. UI shell only — upload is the caller's job (B3 media API). */
export function FileDrop({ onFiles, accept, multiple, maxSize, onReject, disabled, hint, className, compact }: FileDropProps) {
  const t = useUiStrings();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const handle = (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list).slice(0, multiple ? undefined : 1);
    const ok = maxSize ? files.filter((f) => f.size <= maxSize) : files;
    const bad = maxSize ? files.filter((f) => f.size > maxSize) : [];
    if (bad.length) onReject?.(bad);
    if (ok.length) onFiles(ok);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) handle(e.dataTransfer.files);
      }}
      className={cn(
        "relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center transition-colors",
        compact ? "px-4 py-4" : "px-6 py-8",
        over ? "border-primary bg-primary-soft" : "border-line-strong bg-surface-2 hover:border-[var(--mk-emerald-300)]",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <span className="grid size-10 place-items-center rounded-full bg-sunken text-muted">
        <Icon name="upload" size={18} />
      </span>
      <p className="text-sm text-muted">
        {t.dropFiles}{" "}
        <label htmlFor={id} className="cursor-pointer font-medium text-link underline-offset-2 hover:underline has-[:focus-visible]:outline-2">
          {t.browse}
        </label>
      </p>
      {hint ? <p className="text-xs text-subtle">{hint}</p> : accept ? <p className="text-xs text-subtle">{t.fileTypes(accept)}</p> : null}
      <input
        ref={input}
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export type ImagePickerProps = {
  /** Current image URL (existing media) */
  value: string | null;
  /** Fires with a picked file (caller uploads and then sets value), or null on remove */
  onChange: (file: File | null) => void;
  alt?: string;
  aspect?: "square" | "video" | "wide";
  accept?: string;
  maxSize?: number;
  onReject?: (files: File[]) => void;
  className?: string;
};

/** Single image field with preview, replace and remove. */
export function ImagePicker({ value, onChange, alt = "", aspect = "video", accept = "image/jpeg,image/png,image/webp,image/avif", maxSize, onReject, className }: ImagePickerProps) {
  const t = useUiStrings();
  const [local, setLocal] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    if (local) URL.revokeObjectURL(local);
  }, [local]);
  const src = local ?? value;
  const ratio = aspect === "square" ? "aspect-square" : aspect === "wide" ? "aspect-[21/9]" : "aspect-video";
  const pick = (files: File[]) => {
    setLocal(URL.createObjectURL(files[0]));
    onChange(files[0]);
  };
  if (!src) return <FileDrop className={cn(ratio, className)} accept={accept} maxSize={maxSize} onReject={onReject} onFiles={pick} compact />;
  return (
    <div className={cn("group relative overflow-hidden rounded-xl border border-line bg-sunken", ratio, className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- blob/external previews */}
      <img src={src} alt={alt} className="size-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1.5 bg-gradient-to-t from-black/55 to-transparent p-2 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <Button size="xs" shape="pill" iconLeft="refresh" onClick={() => input.current?.click()}>
          {t.replace}
        </Button>
        <Button
          size="xs"
          shape="pill"
          variant="danger"
          iconLeft="trash"
          onClick={() => {
            setLocal(null);
            onChange(null);
          }}
        >
          {t.remove}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            if (maxSize && f.size > maxSize) onReject?.([f]);
            else pick([f]);
          }
          e.target.value = "";
        }}
      />
    </div>
  );
}
