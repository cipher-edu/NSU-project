"use client";
/** Bitta sozlama kaliti uchun forma (ResourceForm + saveSetting). */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ZodType } from "zod";
import { saveSetting } from "@/app/(admin)/_lib/settings-actions";
import { ResourceForm, type FieldConfig, type FormValues } from "./ResourceForm";
import type { ActionResult } from "./types";

function stripValuePrefix(fields?: Record<string, string>): Record<string, string> | undefined {
  if (!fields) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) out[k.startsWith("value.") ? k.slice(6) : k] = v;
  return out;
}

export function SettingsForm({
  settingKey,
  version,
  initial,
  fields,
  schema,
  toValue,
  path,
  readOnly,
  disableHotkey,
  resetOnSave,
}: {
  settingKey: string;
  version: number | null;
  initial: FormValues;
  fields: FieldConfig[];
  schema?: ZodType;
  toValue: (v: FormValues) => unknown;
  path: string;
  readOnly?: boolean;
  disableHotkey?: boolean;
  resetOnSave?: boolean;
}) {
  const router = useRouter();
  const [ver, setVer] = useState(version);
  const [seq, setSeq] = useState(0);
  useEffect(() => {
    setVer(version);
  }, [version]);
  return (
    <ResourceForm
      key={`${settingKey}:${version ?? "new"}:${seq}`}
      fields={readOnly ? fields.map((f) => ({ ...f, disabled: true })) : fields}
      schema={schema}
      initial={initial}
      hideFooter={readOnly}
      disableHotkey={readOnly || disableHotkey}
      onReload={() => {
        setSeq((n) => n + 1);
        router.refresh();
      }}
      onSubmit={async (v): Promise<ActionResult> => {
        const r = await saveSetting(settingKey, toValue(v), ver, path);
        if (r.ok) {
          setVer(r.data.version);
          if (resetOnSave) setSeq((n) => n + 1);
          return r;
        }
        return { ...r, fields: stripValuePrefix(r.fields) };
      }}
      onSuccess={() => router.refresh()}
    />
  );
}
