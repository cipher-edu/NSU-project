"use client";
/** `home.sections` sozlamasi formasi (bo'limlar ko'rinishi, raqamlar, kampus, foydali kartalar, galereya, suratlar). */
import { z } from "zod";
import { SettingsForm } from "@/components/admin/SettingsForm";
import type { FieldConfig, FormValues } from "@/components/admin/ResourceForm";
import type { I18n } from "@/components/admin/types";

export const SECTIONS: { id: string; label: string }[] = [
  { id: "universitet", label: "Universitet (kirish va raqamlar)" },
  { id: "vista", label: "Vista (katta surat)" },
  { id: "fakultetlar", label: "Fakultetlar" },
  { id: "yangiliklar", label: "Yangiliklar" },
  { id: "kampus", label: "Kampus statistikasi" },
  { id: "foydali", label: "Foydali kartalar" },
  { id: "galereya", label: "Galereya" },
  { id: "ariza", label: "Ariza formasi" },
  { id: "final", label: "Yakuniy blok" },
];

export type HomeSections = {
  hidden: string[];
  university: { value: number; unit: string; label: I18n }[];
  campus: { value: number; unit: I18n; label: I18n }[];
  useful: { href: string; img: string }[];
  gallery: { img: string; title: I18n; note: I18n }[];
  facultyImages: Record<string, string>;
  vistaImage: string;
  finalImage: string;
  newsCount: number;
};

const i18n = (v: unknown): I18n => {
  const o = (v && typeof v === "object" ? v : {}) as Partial<I18n>;
  return { uz: o.uz ?? "", ru: o.ru ?? "", en: o.en ?? "" };
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function toForm(v: Partial<HomeSections> | null): FormValues {
  const hidden = new Set(v?.hidden ?? []);
  return {
    ...Object.fromEntries(SECTIONS.map((s) => [`show_${s.id}`, !hidden.has(s.id)])),
    university: (v?.university ?? []).map((x) => ({ value: num(x.value), unit: str(x.unit), label: i18n(x.label) })),
    campus: (v?.campus ?? []).map((x) => ({ value: num(x.value), unit: i18n(x.unit), label: i18n(x.label) })),
    useful: (v?.useful ?? []).map((x) => ({ href: str(x.href), img: str(x.img) || null })),
    gallery: (v?.gallery ?? []).map((x) => ({ img: str(x.img) || null, title: i18n(x.title), note: i18n(x.note) })),
    facultyImages: Object.entries(v?.facultyImages ?? {}).map(([key, img]) => ({ key, img: str(img) || null })),
    vistaImage: v?.vistaImage || null,
    finalImage: v?.finalImage || null,
    newsCount: v?.newsCount ?? 6,
  };
}

function toValue(f: FormValues): HomeSections {
  return {
    hidden: SECTIONS.filter((s) => !f[`show_${s.id}`]).map((s) => s.id),
    university: arr(f.university).map((x) => ({ value: num(x.value), unit: str(x.unit).trim(), label: i18n(x.label) })),
    campus: arr(f.campus).map((x) => ({ value: num(x.value), unit: i18n(x.unit), label: i18n(x.label) })),
    useful: arr(f.useful).map((x) => ({ href: str(x.href), img: str(x.img) })),
    gallery: arr(f.gallery).map((x) => ({ img: str(x.img), title: i18n(x.title), note: i18n(x.note) })),
    facultyImages: Object.fromEntries(arr(f.facultyImages).filter((x) => str(x.key).trim()).map((x) => [str(x.key).trim(), str(x.img)])),
    vistaImage: str(f.vistaImage),
    finalImage: str(f.finalImage),
    newsCount: Math.max(0, Math.min(24, num(f.newsCount))),
  };
}

const schema = z
  .object({
    newsCount: z.number({ error: "Son kiriting" }).int().min(0, "0…24").max(24, "0…24"),
    university: z.array(z.object({ value: z.number({ error: "Son kiriting" }), label: z.object({ uz: z.string().trim().min(1, "Yorliq (uz) majburiy") }).loose() }).loose()),
    campus: z.array(z.object({ value: z.number({ error: "Son kiriting" }), label: z.object({ uz: z.string().trim().min(1, "Yorliq (uz) majburiy") }).loose() }).loose()),
    useful: z.array(z.object({ href: z.string({ error: "Sahifani tanlang" }).regex(/^\//, "Sahifani tanlang"), img: z.string({ error: "Surat tanlang" }).min(1, "Surat tanlang") }).loose()),
    gallery: z.array(z.object({ img: z.string({ error: "Surat tanlang" }).min(1, "Surat tanlang") }).loose()),
    facultyImages: z.array(z.object({ key: z.string({ error: "Kalit majburiy" }).trim().min(1, "Kalit majburiy") }).loose()),
  })
  .loose();

export function HomeSectionsForm({ value, version, readOnly, pageOptions }: { value: Partial<HomeSections> | null; version: number | null; readOnly: boolean; pageOptions: { value: string; label: string }[] }) {
  const initial = toForm(value);
  // Hozirgi qiymatlar ro'yxatda bo'lmasa ham tanlovda ko'rinsin
  const known = new Set(pageOptions.map((o) => o.value));
  const extra = (value?.useful ?? []).map((u) => u.href).filter((h) => h && !known.has(h));
  const opts = [...pageOptions, ...extra.map((h) => ({ value: h, label: `${h} (ro'yxatda yo'q)` }))];
  const facultyPages = pageOptions.filter((o) => o.value.startsWith("/faculties/"));
  const knownFac = new Set(facultyPages.map((o) => o.value));
  const extraFac = Object.keys(value?.facultyImages ?? {}).filter((k) => k && !knownFac.has(k));
  const facOpts = [...facultyPages, ...extraFac.map((k) => ({ value: k, label: k }))];

  const fields: FieldConfig[] = [
    ...SECTIONS.map((s): FieldConfig => ({ name: `show_${s.id}`, label: s.label, kind: "switch", span: 2 })),
    { name: "newsCount", label: "Yangiliklar soni (bosh sahifada)", kind: "number", span: 2, help: "0…24" },
    { name: "vistaImage", label: "Vista surati", kind: "image", span: 2 },
    { name: "finalImage", label: "Yakuniy blok surati", kind: "image", span: 2 },
    {
      name: "university",
      label: "Universitet raqamlari",
      kind: "repeater",
      itemLabel: "Raqam",
      itemFields: [
        { name: "value", label: "Qiymat", kind: "number", span: 2 },
        { name: "unit", label: "Birlik (masalan +)", kind: "text", span: 2 },
        { name: "label", label: "Yorliq", kind: "i18n" },
      ],
    },
    {
      name: "campus",
      label: "Kampus statistikasi",
      kind: "repeater",
      itemLabel: "Ko'rsatkich",
      itemFields: [
        { name: "value", label: "Qiymat", kind: "number", span: 2 },
        { name: "unit", label: "Birlik", kind: "i18n", span: 2 },
        { name: "label", label: "Yorliq", kind: "i18n" },
      ],
    },
    {
      name: "useful",
      label: "Foydali kartalar",
      kind: "repeater",
      itemLabel: "Karta",
      itemFields: [
        { name: "href", label: "Sahifa", kind: "select", options: opts },
        { name: "img", label: "Surat", kind: "image" },
      ],
    },
    {
      name: "gallery",
      label: "Galereya",
      kind: "repeater",
      itemLabel: "Surat",
      itemFields: [
        { name: "img", label: "Surat", kind: "image" },
        { name: "title", label: "Sarlavha", kind: "i18n", span: 2 },
        { name: "note", label: "Izoh", kind: "i18n", span: 2 },
      ],
    },
    {
      name: "facultyImages",
      label: "Fakultet suratlari",
      kind: "repeater",
      itemLabel: "Fakultet",
      help: "To'liq fakultet sahifasi yo'li (masalan /faculties/tarix).",
      itemFields: [
        facOpts.length
          ? { name: "key", label: "Fakultet sahifasi", kind: "select", options: facOpts, span: 2 }
          : { name: "key", label: "Fakultet yo'li", kind: "text", placeholder: "/faculties/tarix", span: 2 },
        { name: "img", label: "Surat", kind: "image", span: 2 },
      ],
    },
  ];

  return <SettingsForm settingKey="home.sections" version={version} initial={initial} fields={fields} schema={schema} toValue={toValue} path="/home" readOnly={readOnly} />;
}
