"use client";

import { useId, useState } from "react";
import { cn } from "./cn";
import { Tabs } from "./Tabs";
import { Input, Textarea } from "./Input";
import { useUiStrings } from "./strings";

export type Locale = "uz" | "ru" | "en";
export type I18nText = { uz: string; ru: string; en: string };
export const LOCALES: { id: Locale; label: string }[] = [
  { id: "uz", label: "O'zbekcha" },
  { id: "ru", label: "Русский" },
  { id: "en", label: "English" },
];

export type I18nFieldProps = {
  label: React.ReactNode;
  value: I18nText;
  onChange: (value: I18nText) => void;
  multiline?: boolean;
  rows?: number;
  /** uz is always required by data rules; set false only for optional texts */
  required?: boolean;
  hint?: React.ReactNode;
  /** Per-locale errors, e.g. { uz: "Majburiy" } */
  errors?: Partial<Record<Locale, string>>;
  maxLength?: number;
  placeholder?: Partial<Record<Locale, string>>;
  className?: string;
};

/** One translatable field: uz/ru/en tabs; dots show missing translations / errors. */
export function I18nField({ label, value, onChange, multiline, rows = 3, required = true, hint, errors, maxLength, placeholder, className }: I18nFieldProps) {
  const t = useUiStrings();
  const base = useId().replace(/:/g, "");
  const [loc, setLoc] = useState<Locale>("uz");
  const err = errors?.[loc];
  const inputId = `${base}-in-${loc}`;
  const descIds = [err ? `${base}-err` : null, hint ? `${base}-hint` : null].filter(Boolean).join(" ") || undefined;
  const common = {
    id: inputId,
    value: value[loc],
    maxLength,
    lang: loc,
    placeholder: placeholder?.[loc],
    required: required && loc === "uz",
    "aria-invalid": err ? true : undefined,
    "aria-describedby": descIds,
    "aria-labelledby": `${base}-label ${base}-tab-${loc}`,
  } as const;
  const set = (v: string) => onChange({ ...value, [loc]: v });

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label id={`${base}-label`} htmlFor={inputId} className="text-sm font-medium text-fg">
          {label}
          {required ? <span className="ml-0.5 text-danger" aria-hidden>*</span> : null}
        </label>
        <Tabs
          idBase={base}
          variant="pill"
          size="sm"
          value={loc}
          onChange={(id) => setLoc(id as Locale)}
          items={LOCALES.map((l) => ({
            id: l.id,
            label: l.id.toUpperCase(),
            dot: errors?.[l.id] ? "danger" : !value[l.id]?.trim() ? (l.id === "uz" && required ? "danger" : "warning") : undefined,
          }))}
        />
      </div>
      <div role="tabpanel" id={`${base}-panel-${loc}`} aria-labelledby={`${base}-tab-${loc}`}>
        {multiline ? <Textarea {...common} rows={rows} onChange={(e) => set(e.target.value)} /> : <Input {...common} onChange={(e) => set(e.target.value)} />}
      </div>
      <div className="flex items-start justify-between gap-2 text-xs">
        <div className="min-w-0">
          {err ? <p id={`${base}-err`} className="font-medium text-danger-fg">{err}</p> : null}
          {hint ? <p id={`${base}-hint`} className="text-subtle">{hint}</p> : null}
          {!err && !value[loc]?.trim() && loc !== "uz" ? <p className="text-warning-fg">{t.missingTranslation}</p> : null}
        </div>
        {maxLength ? <span className="mk-num shrink-0 text-subtle">{value[loc].length}/{maxLength}</span> : null}
      </div>
    </div>
  );
}
