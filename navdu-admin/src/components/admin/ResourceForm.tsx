"use client";
/**
 * ResourceForm — zod sxema + maydon konfiguratsiyasi bo'yicha forma.
 * - Klientda validatsiya (blur va submit), server `fields` xatolari shu maydonlarga.
 * - 409 CONFLICT → sariq banner + "Yangisini yuklash".
 * - Saqlanmagan o'zgarishlar: beforeunload + yopishda tasdiq.
 * - ⌘S saqlash. Muvaffaqiyatda toast.
 * Drawer ichida ham (`<ResourceFormDrawer>`), sahifada ham ishlatiladi.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { ZodType } from "zod";
import { Button, ConfirmDialog, Drawer, Field, Switch, cx, inputCls, toast } from "./_temp-ui";
import type { ActionResult, I18n } from "./types";
import { MediaAddButton, MediaField } from "./MediaPicker";
import { RichTextEditor } from "./RichTextEditor";

export type FieldKind = "text" | "textarea" | "number" | "money" | "select" | "switch" | "i18n" | "i18nTextarea" | "i18nHtml" | "image" | "date" | "datetime" | "tags" | "repeater" | "i18nList" | "images" | "password";

export type FieldConfig = {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  help?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  /** 1 = to'liq kenglik (default), 2 = yarim. */
  span?: 1 | 2;
  disabled?: boolean;
  /** Faqat ma'lum shartda ko'rsatish. */
  visible?: (values: Record<string, unknown>) => boolean;
  /** kind="repeater" uchun element maydonlari. */
  itemFields?: FieldConfig[];
  itemLabel?: string;
};

export type FormValues = Record<string, unknown>;

export type ResourceFormProps = {
  fields: FieldConfig[];
  schema?: ZodType;
  initial: FormValues;
  onSubmit: (values: FormValues) => Promise<ActionResult>;
  onSuccess?: (data: unknown) => void;
  onCancel?: () => void;
  onReload?: () => void;
  submitLabel?: string;
  successMessage?: string;
  /** Formani tashqi footer'ga chiqarish uchun (drawer). */
  renderFooter?: (ctx: { submit: () => void; cancel: () => void; saving: boolean; dirty: boolean }) => ReactNode;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
  /** Tashqi submit tugmasi uchun (`<button form={formId}>`). */
  formId?: string;
  hideFooter?: boolean;
  /** Har o'zgarishda (BlockEditor jonli rejimi). */
  onChange?: (values: FormValues) => void;
  /** Tashqaridan boshqariladigan til (berilsa, ichki til tablari ko'rsatilmaydi). */
  lang?: "uz" | "ru" | "en";
  /** ⌘S ni ushlamaslik (masalan BlockEditor o'zi boshqaradi). */
  disableHotkey?: boolean;
  /** Tashqi xatolar (masalan blok validatsiyasi). */
  externalErrors?: Record<string, string>;
  extra?: ReactNode;
};

const LANGS = ["uz", "ru", "en"] as const;

function zodErrors(schema: ZodType | undefined, values: FormValues): Record<string, string> {
  if (!schema) return {};
  const r = schema.safeParse(values);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.map(String).join(".");
    const top = String(issue.path[0] ?? "");
    if (!out[key]) out[key] = issue.message;
    if (top && !out[top]) out[top] = issue.message;
  }
  return out;
}

export function ResourceForm(props: ResourceFormProps) {
  const { fields, schema, initial } = props;
  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [innerLang, setLang] = useState<(typeof LANGS)[number]>("uz");
  const lang = props.lang ?? innerLang;
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();
  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(values) !== initialJson;

  const { onDirtyChange, onSavingChange, onChange } = props;
  // Emit only real changes (not the mount, not StrictMode's double effect run, not an identical re-set)
  const lastEmitted = useRef<string | null>(null);
  useEffect(() => {
    const json = JSON.stringify(values);
    if (lastEmitted.current === null) {
      lastEmitted.current = initialJson;
    }
    if (json === lastEmitted.current) return;
    lastEmitted.current = json;
    onChange?.(values);
  }, [values, onChange, initialJson]);
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  useEffect(() => onSavingChange?.(saving), [saving, onSavingChange]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = (name: string, v: unknown) => {
    setValues((s) => {
      const next = { ...s, [name]: v };
      if (touched[name]) setErrors(zodErrors(schema, next));
      return next;
    });
  };
  const blur = (name: string) => {
    setTouched((t) => ({ ...t, [name]: true }));
    const e = zodErrors(schema, values);
    setErrors((prev) => ({ ...prev, [name]: e[name] ?? "" }));
  };

  const submit = useCallback(async () => {
    const errs = zodErrors(schema, values);
    setErrors(errs);
    setTouched(Object.fromEntries(fields.map((f) => [f.name, true])));
    const firstBad = fields.find((f) => errs[f.name]);
    if (firstBad) {
      if (firstBad.kind.startsWith("i18n")) {
        const l = LANGS.find((x) => errs[`${firstBad.name}.${x}`]);
        if (l) setLang(l);
      }
      formRef.current?.querySelector<HTMLElement>(`[name="${firstBad.name}"]`)?.focus();
      return;
    }
    setSaving(true);
    setConflict(null);
    setFormError(null);
    try {
      const res = await props.onSubmit(values);
      if (res.ok) {
        toast.success(props.successMessage ?? "Saqlandi");
        props.onSuccess?.(res.data);
      } else if (res.code === "CONFLICT") {
        setConflict(res.message || "Bu yozuvni boshqa foydalanuvchi o'zgartirdi.");
      } else if (res.code === "VALIDATION" && res.fields) {
        const errs: Record<string, string> = { ...res.fields };
        for (const [k, m] of Object.entries(res.fields)) {
          const top = k.split(".")[0];
          if (!errs[top]) errs[top] = k.includes(".") ? `${k.slice(top.length + 1)}: ${m}` : m;
        }
        setErrors(errs);
        setTouched(Object.fromEntries(Object.keys(errs).map((k) => [k.split(".")[0], true])));
        setFormError(res.message);
      } else {
        setFormError(res.message);
        toast.error(res.message);
      }
    } catch {
      setFormError("Server bilan aloqa uzildi. Qayta urinib ko'ring.");
    } finally {
      setSaving(false);
    }
  }, [schema, values, fields, props]);

  // ⌘S
  useEffect(() => {
    if (props.disableHotkey) return;
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void submit();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [submit, props.disableHotkey]);

  const cancel = () => props.onCancel?.();
  const hasI18n = fields.some((f) => f.kind.startsWith("i18n") || (f.kind === "repeater" && (f.itemFields ?? []).some((x) => x.kind.startsWith("i18n"))));
  const allErrors: Record<string, string> = { ...(props.externalErrors ?? {}), ...errors };

  const render = (f: FieldConfig) => {
    const id = `${baseId}-${f.name}`;
    const v = values[f.name];
    const err = errors[f.name] || props.externalErrors?.[f.name] || (f.kind.startsWith("i18n") ? errors[`${f.name}.${lang}`] : undefined);
    const common = {
      id,
      name: f.name,
      disabled: f.disabled,
      "aria-invalid": !!err,
      placeholder: f.placeholder,
      onBlur: () => blur(f.name),
    };
    const control = <FieldControl f={f} value={v} onChange={(x) => set(f.name, x)} lang={lang} common={common} errors={allErrors} />;
    const label = f.kind.startsWith("i18n") ? `${f.label} (${lang})` : f.label;
    return (
      <div key={f.name} className={cx(f.span === 2 ? "sm:col-span-1" : "sm:col-span-2")}>
        <Field label={label} htmlFor={id} required={f.required} error={touched[f.name] || errors[f.name] || props.externalErrors?.[f.name] ? err : undefined} help={f.help}>
          {control}
        </Field>
      </div>
    );
  };

  return (
    <form
      ref={formRef}
      id={props.formId}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3"
    >
      {conflict && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] p-3 text-[13px] text-[var(--mk-warning-fg)]">
          <p className="font-medium">Ziddiyat: {conflict}</p>
          <p className="mt-0.5">Sizning o&apos;zgarishlaringiz saqlanmadi. Yangi versiyani yuklab, qayta kiriting.</p>
          {props.onReload && (
            <Button size="sm" className="mt-2" onClick={props.onReload} type="button">
              Yangisini yuklash
            </Button>
          )}
        </div>
      )}
      {formError && !conflict && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-danger-line)] bg-[var(--mk-danger-soft)] p-2.5 text-[13px] text-[var(--mk-danger-fg)]">
          {formError}
        </div>
      )}
      {hasI18n && !props.lang && <LangTabs lang={lang} onChange={setLang} values={values} fields={fields} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields.filter((f) => !f.visible || f.visible(values)).map(render)}</div>
      {props.extra}
      {props.hideFooter ? null : props.renderFooter ? (
        props.renderFooter({ submit: () => void submit(), cancel, saving, dirty })
      ) : (
        <div className="flex justify-end gap-2 border-t border-[var(--mk-line)] pt-3">
          {props.onCancel && (
            <Button type="button" onClick={cancel}>
              Orqaga
            </Button>
          )}
          <Button type="submit" variant="primary" loading={saving} title="Saqlash (⌘S)">
            {props.submitLabel ?? "Saqlash"}
          </Button>
        </div>
      )}
    </form>
  );
}

export function LangTabs({
  lang,
  onChange,
  values,
  fields,
}: {
  lang: "uz" | "ru" | "en";
  onChange: (l: "uz" | "ru" | "en") => void;
  values?: FormValues;
  fields?: FieldConfig[];
}) {
  const filled = (l: string) =>
    !fields || !values || fields.filter((f) => f.kind.startsWith("i18n") && f.kind !== "i18nList" && f.required).every((f) => !!(values[f.name] as I18n | undefined)?.[l as "uz"]);
  return (
    <div role="tablist" aria-label="Til" className="inline-flex w-fit rounded-full border border-[var(--mk-line)] bg-[var(--mk-sunken)] p-0.5">
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="tab"
          aria-selected={lang === l}
          onClick={() => onChange(l)}
          className={cx(
            "inline-flex h-6 items-center gap-1 rounded-full px-3 text-xs font-medium uppercase",
            lang === l ? "bg-[var(--mk-surface)] text-[var(--mk-fg)] shadow-[var(--mk-shadow-xs)]" : "text-[var(--mk-fg-muted)]",
          )}
        >
          {l}
          <span className={cx("size-1.5 rounded-full", filled(l) ? "bg-[var(--mk-success)]" : "bg-[var(--mk-line-strong)]")} />
        </button>
      ))}
    </div>
  );
}

/** Drawer ichidagi forma: yopishda saqlanmagan o'zgarishlar tasdig'i. */
export function ResourceFormDrawer({
  open,
  title,
  onClose,
  width,
  extraFooter,
  ...form
}: Omit<ResourceFormProps, "onCancel" | "renderFooter" | "onDirtyChange" | "formId"> & {
  open: boolean;
  title: string;
  onClose: () => void;
  width?: number;
  /** Footer chap tomonidagi qo'shimcha amal (masalan o'chirish). */
  extraFooter?: ReactNode;
}) {
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState(false);
  const formId = useId();
  const tryClose = () => (dirty ? setAsk(true) : onClose());
  return (
    <>
      <Drawer
        open={open}
        onClose={tryClose}
        title={title}
        width={width}
        footer={
          <>
            {extraFooter && <span className="mr-auto">{extraFooter}</span>}
            <Button onClick={tryClose}>{form.hideFooter ? "Yopish" : "Orqaga"}</Button>
            {!form.hideFooter && (
              <Button type="submit" form={formId} variant="primary" loading={saving} title="Saqlash (⌘S)">
                {form.submitLabel ?? "Saqlash"}
              </Button>
            )}
          </>
        }
      >
        {open && (
          <ResourceForm
            {...form}
            formId={formId}
            hideFooter
            onDirtyChange={setDirty}
            onSavingChange={setSaving}
            onSuccess={(d) => {
              setDirty(false);
              form.onSuccess?.(d);
              onClose();
            }}
          />
        )}
      </Drawer>
      <ConfirmDialog
        open={ask}
        title="O'zgarishlar saqlanmagan"
        body="Chiqsangiz, kiritilgan o'zgarishlar yo'qoladi."
        confirmLabel="Chiqish"
        tone="danger"
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          setAsk(false);
          setDirty(false);
          onClose();
        }}
      />
    </>
  );
}

type Common = {
  id: string;
  name: string;
  disabled?: boolean;
  "aria-invalid": boolean;
  placeholder?: string;
  onBlur?: () => void;
};

/** Bitta maydon boshqaruvi (ResourceForm va repeater ichida qayta ishlatiladi). */
export function FieldControl({
  f,
  value: v,
  onChange: set,
  lang,
  common,
  errors,
}: {
  f: FieldConfig;
  value: unknown;
  onChange: (v: unknown) => void;
  lang: "uz" | "ru" | "en";
  common: Common;
  errors?: Record<string, string>;
}): ReactNode {
  switch (f.kind) {
    case "textarea":
      return <textarea {...common} rows={4} className={cx(inputCls, "h-auto py-1.5")} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />;
    case "number":
    case "money":
      return (
        <div className="relative">
          <input
            {...common}
            inputMode="numeric"
            className={cx(inputCls, "text-right tabular-nums", f.kind === "money" && "pr-12")}
            value={v == null || v === "" ? "" : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d-]/g, "");
              set(raw === "" ? null : Number(raw));
            }}
          />
          {f.kind === "money" && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-[var(--mk-fg-subtle)]">so&apos;m</span>}
        </div>
      );
    case "select":
      return (
        <select {...common} className={inputCls} value={String(v ?? "")} onChange={(e) => set(e.target.value || null)}>
          <option value="">— tanlang —</option>
          {f.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "switch":
      return <Switch checked={!!v} onCheckedChange={(x) => set(x)} disabled={f.disabled} label={f.label} />;
    case "date":
      return <input {...common} type="date" className={inputCls} value={String(v ?? "").slice(0, 10)} onChange={(e) => set(e.target.value || null)} />;
    case "datetime":
      return <input {...common} type="datetime-local" className={inputCls} value={String(v ?? "").slice(0, 16)} onChange={(e) => set(e.target.value || null)} />;
    case "password":
      return <input {...common} type="password" autoComplete="new-password" className={inputCls} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />;
    case "i18nHtml": {
      const obj = (v as I18n | undefined) ?? { uz: "", ru: "", en: "" };
      return <HtmlEditor common={common} lang={lang} value={obj[lang] ?? ""} onChange={(val) => set({ ...obj, [lang]: val })} />;
    }
    case "tags":
      return (
        <input
          {...common}
          className={inputCls}
          value={Array.isArray(v) ? (v as string[]).join(", ") : ""}
          onChange={(e) => set(e.target.value.split(",").map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1))}
          placeholder={f.placeholder ?? "vergul bilan ajrating"}
        />
      );
    case "image":
      return <MediaField id={common.id} invalid={common["aria-invalid"]} disabled={f.disabled} placeholder={f.placeholder} value={typeof v === "string" && v ? v : null} onChange={(x) => set(x)} />;
    case "i18n":
    case "i18nTextarea": {
      const obj = (v as I18n | undefined) ?? { uz: "", ru: "", en: "" };
      const onCh = (val: string) => set({ ...obj, [lang]: val });
      return f.kind === "i18n" ? (
        <input {...common} lang={lang} className={inputCls} value={obj[lang] ?? ""} onChange={(e) => onCh(e.target.value)} />
      ) : (
        <textarea {...common} lang={lang} rows={4} className={cx(inputCls, "h-auto py-1.5")} value={obj[lang] ?? ""} onChange={(e) => onCh(e.target.value)} />
      );
    }
    case "i18nList": {
      const items = Array.isArray(v) ? (v as I18n[]) : [];
      return (
        <div className="flex flex-col gap-1.5">
          {items.map((it, i) => (
            <div key={i} className="flex gap-1">
              <input
                className={inputCls}
                disabled={f.disabled}
                lang={lang}
                name={`${f.name}.${i}`}
                aria-label={`${f.label} ${i + 1}`}
                value={it?.[lang] ?? ""}
                onChange={(e) => set(items.map((x, j) => (j === i ? { ...{ uz: "", ru: "", en: "" }, ...x, [lang]: e.target.value } : x)))}
              />
              {!f.disabled && (
                <Button type="button" size="sm" variant="ghost" aria-label="O'chirish" onClick={() => set(items.filter((_, j) => j !== i))}>
                  ✕
                </Button>
              )}
            </div>
          ))}
          {!f.disabled && (
            <Button type="button" size="sm" variant="ghost" className="w-fit" onClick={() => set([...items, { uz: "", ru: "", en: "" }])}>
              + Qator qo&apos;shish
            </Button>
          )}
        </div>
      );
    }
    case "images": {
      const items = Array.isArray(v) ? (v as string[]) : [];
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            {items.map((src, i) => (
              <span key={i} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="size-14 rounded border border-[var(--mk-line)] object-cover" />
                {!f.disabled && (
                  <button
                    type="button"
                    aria-label="Olib tashlash"
                    onClick={() => set(items.filter((_, j) => j !== i))}
                    className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-[var(--mk-danger)] text-[9px] text-white"
                  >
                    ✕
                  </button>
                )}
              </span>
            ))}
          </div>
          {!f.disabled && (
            <div>
              <MediaAddButton disabled={f.disabled} onAdd={(paths) => set([...items, ...paths.filter((x) => !items.includes(x))])} />
            </div>
          )}
          <input
            {...common}
            className={inputCls}
            placeholder="yoki /img/... yo'lini kiriting va Enter bosing"
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const val = e.currentTarget.value.trim();
              if (val) set([...items, val]);
              e.currentTarget.value = "";
            }}
          />
        </div>
      );
    }
    case "repeater": {
      const items = Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
      const sub = f.itemFields ?? [];
      const update = (i: number, patch: Record<string, unknown>) => set(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
      const moveItem = (i: number, d: number) => {
        const j = i + d;
        if (j < 0 || j >= items.length) return;
        const n = [...items];
        [n[i], n[j]] = [n[j], n[i]];
        set(n);
      };
      return (
        <div className="flex flex-col gap-2">
          {items.map((it, i) => (
            <div key={i} className="rounded-[var(--mk-radius-md)] border border-[var(--mk-line)] bg-[var(--mk-surface-2)] p-2">
              <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--mk-fg-muted)]">
                <span>
                  {f.itemLabel ?? "Element"} {i + 1}
                </span>
                {!f.disabled && (
                  <span className="flex gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveItem(i, -1)} aria-label="Yuqoriga" disabled={i === 0}>
                      ↑
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => moveItem(i, 1)} aria-label="Pastga" disabled={i === items.length - 1}>
                      ↓
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => set(items.filter((_, j) => j !== i))} aria-label="O'chirish">
                      ✕
                    </Button>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {sub.map((sf) => {
                  const eff = f.disabled ? { ...sf, disabled: true } : sf;
                  const subKey = `${f.name}.${i}.${sf.name}`;
                  const subErr = errors?.[subKey] ?? errors?.[`${subKey}.${lang}`] ?? errors?.[`${subKey}.uz`];
                  return (
                    <div key={sf.name} className={sf.span === 2 ? "sm:col-span-1" : "sm:col-span-2"}>
                      <Field label={sf.kind.startsWith("i18n") ? `${sf.label} (${lang})` : sf.label} htmlFor={`${common.id}-${i}-${sf.name}`} error={subErr}>
                        <FieldControl
                          f={eff}
                          value={it[sf.name]}
                          lang={lang}
                          errors={errors}
                          onChange={(x) => update(i, { [sf.name]: x })}
                          common={{ id: `${common.id}-${i}-${sf.name}`, name: subKey, "aria-invalid": !!subErr, disabled: eff.disabled, placeholder: sf.placeholder }}
                        />
                      </Field>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {!f.disabled && (
            <Button type="button" size="sm" variant="ghost" className="w-fit border-dashed border-[var(--mk-line-strong)]" onClick={() => set([...items, {}])}>
              + {f.itemLabel ?? "Element"} qo&apos;shish
            </Button>
          )}
        </div>
      );
    }
    default:
      return <input {...common} className={inputCls} value={String(v ?? "")} onChange={(e) => set(e.target.value)} />;
  }
}

/**
 * Matn muharriri (yangiliklar, dastur bo'limlari): vizual (CKEditor uslubida) + "HTML kod" rejimi.
 * Til tabi almashganda muharrir yangi qiymatni yuklaydi. Saqlashda server sanitize qiladi (security/sanitize.ts).
 */
export function HtmlEditor({ common, lang, value, onChange, rows = 12 }: { common: Common; lang: "uz" | "ru" | "en"; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <RichTextEditor
      id={common.id}
      lang={lang}
      value={value}
      onChange={onChange}
      disabled={common.disabled}
      invalid={common["aria-invalid"] === true}
      minHeight={Math.max(200, rows * 22)}
    />
  );
}
