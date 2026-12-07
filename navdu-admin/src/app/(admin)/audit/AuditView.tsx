"use client";
import { useState } from "react";
import Link from "next/link";
import { ResourceListPage } from "@/components/admin/ResourceListPage";
import { Badge, Drawer } from "@/components/admin/_temp-ui";
import { formatDateTime, type ListMeta } from "@/components/admin/types";

export type AuditRow = {
  id: string;
  actorId: string | null;
  actorLabel: string | null;
  actorName?: string | null;
  actorLogin?: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  at: string;
};

const ENTITY: Record<string, string> = {
  pages: "Sahifa", page_versions: "Sahifa versiyasi", navigation: "Menyu", news: "Yangilik", programs: "Ta'lim dasturi", media: "Media", leads: "Ariza",
  users: "Foydalanuvchi", settings: "Sozlama", ui_strings: "Interfeys matni", "ui-strings": "Interfeys matni", ip_blocks: "IP blok", telegram: "Telegram",
};
const tone = (a: string) => (a.endsWith(".delete") || a.includes("failed") || a.includes("lockout") ? "red" : a.endsWith(".create") ? "green" : a.includes("publish") ? "violet" : a.startsWith("auth.") ? "gray" : "blue");
const VERB: Record<string, string> = {
  create: "Yaratildi", update: "O'zgartirildi", delete: "O'chirildi", restore: "Tiklandi", reorder: "Tartib o'zgardi", publish: "E'lon qilindi", unpublish: "E'londan olindi",
  draft: "Qoralama saqlandi", status: "Holat o'zgardi", archive: "Arxivlandi", "restore-version": "Versiya tiklandi", tree: "Daraxt saqlandi", test: "Sinov xabari", login: "Kirdi", logout: "Chiqdi", failed: "Muvaffaqiyatsiz kirish",
  lockout: "Bloklandi", "password.change": "Parol almashtirildi", "password.reset": "Parol tiklandi", "sessions.revoke": "Sessiyalar tugatildi", set: "Sozlama o'zgardi",
};
/** "news.update" → "Yangilik · O'zgartirildi" */
function actionLabel(a: string): string {
  const [ent, ...rest] = a.split(".");
  const verb = rest.join(".");
  const e = ent === "auth" ? "Kirish" : (ENTITY[ent] ?? ENTITY[ent.replace(/-/g, "_")] ?? ent);
  const v = VERB[verb] ?? VERB[rest[rest.length - 1] ?? ""] ?? verb;
  return v ? `${e} · ${v}` : e;
}
const LINK: Record<string, (id: string) => string> = {
  pages: (id) => `/pages/${id}`,
  programs: (id) => `/programs/${id}`,
  news: (id) => `/news?open=${id}`,
  leads: (id) => `/leads?open=${id}`,
  navigation: () => "/navigation",
  users: () => "/users",
  settings: () => "/settings",
};
/** Inson o'qiydigan nom: before/after dagi number/name/title/login, aks holda qisqa id. */
function recordName(r: AuditRow): string {
  for (const src of [r.after, r.before]) {
    if (!src) continue;
    for (const k of ["number", "login", "name", "title", "label", "code", "sku", "slug", "path", "ip"]) {
      const v = src[k];
      if (typeof v === "string" && v) return v;
      if (v && typeof v === "object" && typeof (v as { uz?: string }).uz === "string" && (v as { uz: string }).uz) return (v as { uz: string }).uz;
    }
  }
  return r.entityId ? `#${r.entityId.slice(0, 8)}` : "—";
}
const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v, null, 1));

export function AuditView(p: { rows: AuditRow[]; meta: ListMeta; error: string | null; users: { value: string; label: string }[] }) {
  const [open, setOpen] = useState<AuditRow | null>(null);
  const uName = new Map(p.users.map((u) => [u.value, u.label]));
  const who = (r: AuditRow) => r.actorName ?? (r.actorId ? uName.get(r.actorId) : undefined) ?? r.actorLogin ?? r.actorLabel ?? (r.actorId ? r.actorId.slice(0, 8) : "tizim");
  const keys = open ? [...new Set([...Object.keys(open.before ?? {}), ...Object.keys(open.after ?? {})])] : [];
  return (
    <>
      <ResourceListPage<AuditRow>
        title="Audit jurnali"
        description="Kim, nima, qachon o'zgartirdi. Faqat o'qish."
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={(r) => r.id}
        onRowClick={setOpen}
        searchPlaceholder="Amal, resurs yoki IP…  /"
        emptyTitle="Yozuvlar yo'q"
        columns={[
          { key: "at", header: "Vaqt", sortable: true, width: 150, cell: (r) => <span className="tabular-nums">{formatDateTime(r.at)}</span> },
          { key: "actor", header: "Foydalanuvchi", cell: who },
          { key: "action", header: "Amal", sortable: true, cell: (r) => <span title={r.action}><Badge tone={tone(r.action)}>{actionLabel(r.action)}</Badge></span> },
          { key: "entity", header: "Resurs", sortable: true, cell: (r) => ENTITY[r.entity] ?? r.entity },
          {
            key: "entityId",
            header: "Yozuv",
            cell: (r) => {
              const href = r.entityId ? LINK[r.entity]?.(r.entityId) : undefined;
              const name = recordName(r);
              return href ? (
                <Link href={href} onClick={(e) => e.stopPropagation()} className="text-[var(--mk-link)] hover:underline">
                  {name}
                </Link>
              ) : (
                <span title={r.entityId ?? undefined}>{name}</span>
              );
            },
          },
          { key: "ip", header: "IP", cell: (r) => <code className="text-xs">{r.ip ?? "—"}</code> },
        ]}
        filters={[
          { key: "entity", label: "Resurs", options: Object.entries(ENTITY).map(([value, label]) => ({ value, label })) },
          ...(p.users.length ? [{ key: "actorId", label: "Foydalanuvchi", options: p.users }] : []),
        ]}
      />
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `${actionLabel(open.action)} · ${formatDateTime(open.at)}` : ""} width={640}>
        {open && (
          <div className="flex flex-col gap-3 text-[13px]">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-[var(--mk-fg-muted)]">Foydalanuvchi</dt>
              <dd>{who(open)}</dd>
              <dt className="text-[var(--mk-fg-muted)]">Resurs</dt>
              <dd>
                {ENTITY[open.entity] ?? open.entity} <code className="text-xs">{open.entityId}</code>
              </dd>
              <dt className="text-[var(--mk-fg-muted)]">IP</dt>
              <dd>{open.ip ?? "—"}</dd>
            </dl>
            {keys.length ? (
              <table className="w-full table-fixed border-collapse text-xs">
                <thead>
                  <tr className="text-left text-[var(--mk-fg-muted)]">
                    <th className="w-1/4 border-b border-[var(--mk-line)] py-1">Maydon</th>
                    <th className="border-b border-[var(--mk-line)] py-1">Oldin</th>
                    <th className="border-b border-[var(--mk-line)] py-1">Keyin</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k} className="align-top">
                      <td className="border-b border-[var(--mk-line-subtle)] py-1 pr-2 font-medium">{k}</td>
                      <td className="border-b border-[var(--mk-line-subtle)] bg-[var(--mk-danger-soft)] p-1">
                        <pre className="font-mono break-words whitespace-pre-wrap">{show(open.before?.[k])}</pre>
                      </td>
                      <td className="border-b border-[var(--mk-line-subtle)] bg-[var(--mk-success-soft)] p-1">
                        <pre className="font-mono break-words whitespace-pre-wrap">{show(open.after?.[k])}</pre>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[var(--mk-fg-subtle)]">O&apos;zgarishlar tafsiloti yo&apos;q.</p>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}
