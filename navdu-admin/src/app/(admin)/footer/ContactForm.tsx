"use client";
/** `site.contact` sozlamasi: telefon, email, qabul, ariza havolasi, ijtimoiy tarmoqlar, yangilik kanallari. */
import { z } from "zod";
import { SettingsForm } from "@/components/admin/SettingsForm";
import type { FieldConfig, FormValues } from "@/components/admin/ResourceForm";

export type Contact = {
  phone: string;
  tel: string;
  email: string;
  admission: string;
  apply: string;
  socials: { label: string; href: string }[];
  newsChannels: { label: string; handle: string; url: string }[];
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

const fields: FieldConfig[] = [
  { name: "phone", label: "Telefon (ko'rinadigan)", kind: "text", span: 2, placeholder: "+998 79 223-00-00" },
  { name: "tel", label: "Telefon (havola uchun)", kind: "text", span: 2, placeholder: "+998792230000", help: "tel: havolasi — faqat raqamlar va +" },
  { name: "email", label: "Email", kind: "text", span: 2 },
  { name: "admission", label: "Qabul komissiyasi email", kind: "text", span: 2 },
  { name: "apply", label: "Ariza havolasi", kind: "text", placeholder: "/pages/admission yoki https://…", help: "\"Ariza topshirish\" tugmasi shu manzilga olib boradi" },
  {
    name: "socials",
    label: "Ijtimoiy tarmoqlar",
    kind: "repeater",
    itemLabel: "Tarmoq",
    itemFields: [
      { name: "label", label: "Nomi", kind: "text", span: 2, placeholder: "Telegram" },
      { name: "href", label: "Havola", kind: "text", span: 2, placeholder: "https://t.me/…" },
    ],
  },
  {
    name: "newsChannels",
    label: "Yangilik kanallari",
    kind: "repeater",
    itemLabel: "Kanal",
    itemFields: [
      { name: "label", label: "Nomi", kind: "text", span: 2 },
      { name: "handle", label: "Handle", kind: "text", span: 2, placeholder: "NavDU_NavSU" },
      { name: "url", label: "Havola", kind: "text", placeholder: "https://t.me/NavDU_NavSU" },
    ],
  },
];

const link = z.string({ error: "Majburiy" }).trim().regex(/^(https?:\/\/|\/|mailto:|tel:)/, "https://, / yoki mailto: bilan boshlansin");
const httpsLink = z.string({ error: "Majburiy" }).trim().regex(/^https:\/\/[^\s<>"'`]+$/, "Havola https:// bilan boshlanishi kerak");
const handleRe = z.string().trim().refine((x) => x === "" || /^@?[A-Za-z0-9_]{2,64}$/.test(x), "Lotin harflari, raqam va '_' (kamida 2 belgi)");
const email = z.string().trim().refine((x) => x === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x), "Email noto'g'ri");
const schema = z
  .object({
    phone: z.string({ error: "Majburiy" }).trim().min(5, "Telefon kiriting"),
    tel: z.string({ error: "Majburiy" }).trim().regex(/^\+?[0-9]{5,20}$/, "Faqat raqamlar (masalan +998792237789)"),
    email,
    admission: email,
    apply: z.string().trim().refine((x) => x === "" || /^(https?:\/\/|\/)/.test(x), "/ yoki https:// bilan boshlansin"),
    socials: z.array(z.object({ label: z.string({ error: "Nomi majburiy" }).trim().min(1, "Nomi majburiy"), href: link }).loose()),
    newsChannels: z.array(z.object({ label: z.string({ error: "Nomi majburiy" }).trim().min(1, "Nomi majburiy"), handle: handleRe, url: httpsLink }).loose()),
  })
  .loose();

export function ContactForm({ value, version, readOnly }: { value: Partial<Contact> | null; version: number | null; readOnly: boolean }) {
  const initial: FormValues = {
    phone: value?.phone ?? "",
    tel: value?.tel ?? "",
    email: value?.email ?? "",
    admission: value?.admission ?? "",
    apply: value?.apply ?? "",
    socials: (value?.socials ?? []).map((s) => ({ label: s.label ?? "", href: s.href ?? "" })),
    newsChannels: (value?.newsChannels ?? []).map((s) => ({ label: s.label ?? "", handle: s.handle ?? "", url: s.url ?? "" })),
  };
  const toValue = (f: FormValues): Contact => ({
    phone: str(f.phone),
    tel: str(f.tel),
    email: str(f.email),
    admission: str(f.admission),
    apply: str(f.apply),
    socials: arr(f.socials).map((s) => ({ label: str(s.label), href: str(s.href) })),
    newsChannels: arr(f.newsChannels).map((s) => ({ label: str(s.label), handle: str(s.handle).replace(/^@/, ""), url: str(s.url) })),
  });
  return <SettingsForm settingKey="site.contact" version={version} initial={initial} fields={fields} schema={schema} toValue={toValue} path="/footer" readOnly={readOnly} />;
}
