/** Yangi sahifa shablonlari (faqat uz qoralama; ru/en keyin "UZ dan tuzilmani nusxalash" bilan). */
import { emptyContent, newBlock, type Block, type PageContent } from "./blocks";

const b = (type: string, props: Record<string, unknown> = {}): Block => ({ ...newBlock(type), ...props });

export const PAGE_TEMPLATES: Record<string, { label: string; description: string; build: () => PageContent }> = {
  text: {
    label: "Matnli sahifa",
    description: "Hero va bitta matn bloki.",
    build: () => ({ ...emptyContent(), blocks: [b("hero"), b("text", { html: "<p></p>" })] }),
  },
  section: {
    label: "Bo'lim sahifasi",
    description: "Hero, ichki sahifalar kartalari va chaqiriq.",
    build: () => ({ ...emptyContent(), blocks: [b("hero"), b("cards", { columns: 3 }), b("cta")] }),
  },
  faculty: {
    label: "Fakultet",
    description: "Hero, matn, rahbariyat, raqamlar va chaqiriq.",
    build: () => ({ ...emptyContent(), blocks: [b("hero"), b("text", { html: "<p></p>" }), b("people", { heading: "Rahbariyat" }), b("stats"), b("cta")] }),
  },
  documents: {
    label: "Hujjatlar",
    description: "Matn va yuklab olinadigan fayllar ro'yxati.",
    build: () => ({ ...emptyContent(), blocks: [b("text", { html: "<p></p>" }), b("file"), b("file")] }),
  },
};
