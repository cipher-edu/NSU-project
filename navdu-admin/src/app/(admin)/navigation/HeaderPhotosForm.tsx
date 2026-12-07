"use client";
import { SettingsForm } from "@/components/admin/SettingsForm";
import type { FormValues } from "@/components/admin/ResourceForm";

/** `header.photos`: yuqori menyu bo'limlari suratlari (mega-menyuda, bo'lim tartibi bo'yicha). */
export function HeaderPhotosForm({ value, version, readOnly }: { value: string[] | null; version: number | null; readOnly: boolean }) {
  return (
    <SettingsForm
      settingKey="header.photos"
      version={version}
      initial={{ photos: Array.isArray(value) ? value : [] }}
      fields={[{ name: "photos", label: "Suratlar", kind: "images", help: "Tartib menyudagi bo'limlar tartibiga mos keladi (1-surat — 1-bo'lim)." }]}
      toValue={(f: FormValues) => (Array.isArray(f.photos) ? (f.photos as string[]).filter((x) => typeof x === "string" && x.trim()) : [])}
      path="/navigation"
      readOnly={readOnly}
    />
  );
}
