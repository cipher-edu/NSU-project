// Sayt bo'limlari: har birining o'z rangi, tartib raqami va sarlavha ko'rinishi bor.
import type { UiKey } from "@/lib/i18n";

export type Hue = "teal" | "lapis" | "terracotta" | "moss" | "plum" | "ochre" | "slate";
export type Variant = "monument" | "split" | "type" | "band" | "contact";

export type SectionDef = {
  key: string;
  name: UiKey;
  no: string;
  hue: Hue;
  variant: Variant;
  img: string;
};

const defs: Record<string, SectionDef> = {
  about: { key: "about", name: "section.about", no: "01", hue: "teal", variant: "monument", img: "/img/scene/admin.webp" },
  research: { key: "research", name: "section.research", no: "02", hue: "lapis", variant: "type", img: "/img/scene/blockd.webp" },
  admissions: { key: "admissions", name: "section.admissions", no: "03", hue: "terracotta", variant: "split", img: "/img/stela.webp" },
  education: { key: "education", name: "section.education", no: "03", hue: "terracotta", variant: "type", img: "/img/scene/blockc.webp" },
  student: { key: "student", name: "section.student", no: "04", hue: "moss", variant: "band", img: "/img/scene/dorm.webp" },
  international: { key: "international", name: "section.international", no: "05", hue: "lapis", variant: "split", img: "/img/atrium.webp" },
  faculties: { key: "faculties", name: "section.faculties", no: "06", hue: "plum", variant: "monument", img: "/img/scene/alley.webp" },
  news: { key: "news", name: "section.news", no: "07", hue: "slate", variant: "type", img: "/img/scene/stela.webp" },
  contact: { key: "contact", name: "section.contact", no: "08", hue: "teal", variant: "contact", img: "/img/scene/night.webp" },
};

export function sectionFor(path: string): SectionDef {
  if (path.startsWith("/faculties")) return defs.faculties;
  if (path.startsWith("/news") || path.includes("announcements")) return defs.news;
  if (path.startsWith("/pages/contact")) return defs.contact;
  if (path.startsWith("/pages/research") || path.startsWith("/pages/articles")) return defs.research;
  if (path.startsWith("/pages/education")) return defs.education;
  if (path.startsWith("/pages/international")) return defs.international;
  if (path.startsWith("/pages/student-life")) return defs.student;
  if (path.startsWith("/pages/admissions") || path.startsWith("/pages/reception") || path.startsWith("/pages/brosdcast"))
    return defs.admissions;
  return defs.about;
}

// Fakultet suratlari (avvalgi FACULTY_IMG) endi admin "Bosh sahifa" sozlamasida: `home.facultyImages`
// (src/lib/cms.ts, zaxira FALLBACK_FACULTY_IMG).
