"use client";
import { z } from "zod";
import { CrudScreen, type CrudRow } from "@/components/admin/CrudScreen";
import { Badge } from "@/components/admin/_temp-ui";
import { LangDots, Thumb } from "@/components/admin/cells";
import type { FieldConfig, FormValues } from "@/components/admin/ResourceForm";
import { NEWS_TAGS } from "@/components/admin/status";
import { formatDateTime, tr, type I18n, type ListMeta } from "@/components/admin/types";

export type NewsRow = CrudRow & {
  slug: string;
  channel: string;
  sourceUrl: string | null;
  date: string;
  title: I18n;
  lead: I18n;
  html: I18n;
  tag: string;
  tags: string[];
  images: string[];
  video: boolean;
  views: string | null;
  minutes: number | null;
  isPublished: boolean;
  isPinned: boolean;
};

const CHANNEL: Record<string, string> = { nsu: "NavDU kanali", yi: "Yoshlar ittifoqi", admin: "Admin" };
const empty = (): I18n => ({ uz: "", ru: "", en: "" });
const i18n = (v: unknown): I18n => ({ ...empty(), ...((v as object) ?? {}) });

/** ISO → datetime-local (brauzer vaqt zonasida). */
function toLocal(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const fields: FieldConfig[] = [
  { name: "title", label: "Sarlavha", kind: "i18n", required: true },
  { name: "lead", label: "Qisqa matn (lead)", kind: "i18nTextarea" },
  { name: "html", label: "Matn (HTML)", kind: "i18nHtml" },
  { name: "date", label: "Sana va vaqt", kind: "datetime", required: true, span: 2 },
  { name: "tag", label: "Rukn", kind: "select", required: true, span: 2, options: NEWS_TAGS.map((t) => ({ value: t, label: t })) },
  { name: "tags", label: "Teglar", kind: "tags", help: "vergul bilan ajrating" },
  { name: "images", label: "Rasmlar", kind: "images", help: "Birinchi rasm — muqova" },
  { name: "video", label: "Video bor", kind: "switch", span: 2 },
  { name: "minutes", label: "O'qish vaqti (daqiqa)", kind: "number", span: 2 },
  { name: "isPublished", label: "Chop etilgan (saytda ko'rinadi)", kind: "switch", span: 2 },
  { name: "isPinned", label: "Qadalgan (ro'yxat boshida)", kind: "switch", span: 2 },
  { name: "slug", label: "Slug", kind: "text", disabled: true, visible: (v) => !!v.slug, help: "Avtomatik; saytdagi manzil /news/<slug>" },
];

const schema = z
  .object({
    title: z.object({ uz: z.string().trim().min(1, "O'zbekcha sarlavha majburiy").max(300, "Ko'pi bilan 300 belgi") }).loose(),
    date: z.string({ error: "Sana majburiy" }).min(10, "Sana majburiy"),
    tag: z.string({ error: "Ruknni tanlang" }).min(1, "Ruknni tanlang"),
    minutes: z.number().int().min(0).max(600).nullable().optional(),
  })
  .loose();

export function NewsView(p: { rows: NewsRow[]; meta: ListMeta; error: string | null; initialOpen: NewsRow | null; initialCreate?: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean }) {
  return (
    <CrudScreen<NewsRow>
      resource="news"
      path="/news"
      title="Yangiliklar"
      description="Saytdagi yangiliklar. Qadalganlar — birinchi, keyin sana bo'yicha."
      itemName="Yangilik"
      {...p}
      drawerWidth={920}
      columns={[
        { key: "thumb", header: "", width: 48, cell: (r) => <Thumb src={r.images?.[0]} /> },
        {
          key: "title",
          header: "Sarlavha",
          cell: (r) => (
            <span className="flex min-w-0 max-w-[520px] flex-col">
              <span className="truncate font-medium">
                {r.isPinned && <span title="Qadalgan">📌 </span>}
                {tr(r.title) || "(sarlavhasiz)"}
              </span>
              <span className="truncate text-xs text-[var(--mk-fg-subtle)]">{tr(r.lead)}</span>
            </span>
          ),
        },
        { key: "date", header: "Sana", sortable: true, width: 140, cell: (r) => <span className="whitespace-nowrap tabular-nums">{formatDateTime(r.date)}</span> },
        { key: "tag", header: "Rukn", cell: (r) => <Badge tone="teal">{r.tag || "—"}</Badge> },
        { key: "channel", header: "Manba", cell: (r) => <span className="text-xs text-[var(--mk-fg-muted)]">{CHANNEL[r.channel] ?? r.channel}</span> },
        { key: "langs", header: "Tillar", cell: (r) => <LangDots value={r.title} /> },
        { key: "isPublished", header: "Holat", cell: (r) => (r.isPublished ? <Badge tone="green">Chop etilgan</Badge> : <Badge tone="gray">Yashirin</Badge>) },
      ]}
      filters={[
        { key: "tag", label: "Rukn", options: NEWS_TAGS.map((t) => ({ value: t, label: t })) },
        { key: "isPublished", label: "Holat", options: [{ value: "true", label: "Chop etilgan" }, { value: "false", label: "Yashirin" }] },
        { key: "isPinned", label: "Qadalgan", options: [{ value: "true", label: "Ha" }] },
        { key: "channel", label: "Manba", options: Object.entries(CHANNEL).map(([value, label]) => ({ value, label })) },
      ]}
      extraBulk={[]}
      fields={fields}
      schema={schema}
      newValues={() => ({ title: empty(), lead: empty(), html: empty(), date: toLocal(null), tag: "Universitet", tags: [], images: [], video: false, minutes: null, isPublished: true, isPinned: false })}
      toForm={(r) => ({
        title: i18n(r.title),
        lead: i18n(r.lead),
        html: i18n(r.html),
        date: toLocal(r.date),
        tag: r.tag,
        tags: r.tags ?? [],
        images: r.images ?? [],
        video: !!r.video,
        minutes: r.minutes ?? null,
        isPublished: r.isPublished !== false,
        isPinned: !!r.isPinned,
        slug: r.slug,
      })}
      toPayload={(v: FormValues, row) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { slug: _s, minutes, ...rest } = v;
        const d = new Date(String(v.date));
        return {
          ...rest,
          ...(minutes != null && minutes !== "" ? { minutes: Number(minutes) } : { minutes: null }),
          date: Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString(),
          tags: Array.isArray(v.tags) ? (v.tags as string[]).map((t) => t.trim()).filter(Boolean) : [],
          ...(row ? {} : { channel: "admin" }),
        };
      }}
      formTitle={(r) => (r ? `Yangilik: ${tr(r.title).slice(0, 60) || r.slug}` : "Yangi yangilik")}
      rowLabel={(r) => tr(r.title) || r.slug}
      searchPlaceholder="Sarlavha yoki matn…  /"
      emptyTitle="Hali yangilik yo'q"
      emptyDescription="Birinchi yangilikni qo'shing."
    />
  );
}
