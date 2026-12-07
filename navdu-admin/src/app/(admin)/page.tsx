import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/server/rbac";
import { isAuthError } from "@/server/auth";
import { Badge, Card, Icon, Stat, type IconName, type Tone } from "@/components/ui";
import { LEAD_KIND_LABEL, LEAD_STATUS_META } from "@/components/admin/status";
import { formatRelative } from "@/components/admin/types";
import { pageActor } from "./_lib/action";
import { stats, type DashboardStats } from "./_lib/svc";

export const metadata: Metadata = { title: "Boshqaruv paneli" };
export const dynamic = "force-dynamic";

const TONE: Record<string, Tone> = { blue: "info", violet: "violet", amber: "warning", teal: "primary", green: "success", gray: "neutral", red: "danger" };

const AUDIT_ACTION: Record<string, string> = {
  create: "yaratdi",
  update: "o'zgartirdi",
  delete: "o'chirdi",
  restore: "tikladi",
  publish: "e'lon qildi",
  unpublish: "nashrdan oldi",
  archive: "arxivladi",
  restore_version: "versiyani tikladi",
  save_tree: "daraxtni saqladi",
  export: "eksport qildi",
  login: "tizimga kirdi",
  logout: "chiqdi",
  test: "sinov yubordi",
};
function formatAuditAction(a: string): string {
  const verb = a.includes(".") ? a.split(".").slice(1).join(".") : a;
  return AUDIT_ACTION[verb] ?? AUDIT_ACTION[a] ?? verb;
}
const AUDIT_ENTITY: Record<string, string> = {
  pages: "sahifa",
  news: "yangilik",
  programs: "dastur",
  navigation: "menyu",
  leads: "ariza",
  media: "media",
  users: "foydalanuvchi",
  settings: "sozlama",
  ui_strings: "matn",
  "ui-strings": "matn",
};

const siteUrl = () => (process.env.SITE_PUBLIC_URL || process.env.SITE_ASSET_ORIGIN || "http://localhost:3060").replace(/\/$/, "");

export default async function DashboardPage() {
  const { actor, session } = await pageActor("dashboard.read");
  const role = session.user.role;
  const can = (p: string) => hasPermission(role, p);

  let s: DashboardStats | null = null;
  let error: string | null = null;
  try {
    s = await stats.dashboard(actor);
  } catch (e) {
    if (isAuthError(e)) throw e;
    error = (e as Error).message || "Statistikani yuklab bo'lmadi";
  }

  type Tile = { label: string; value: number | string; sub: string; href: string; icon: IconName; perm: string };
  const tiles: Tile[] = s
    ? ([
        ...(s.pages ? [{ label: "Sahifalar", value: s.pages.total, sub: `${s.pages.published} e'lon qilingan · ${s.pages.draft} qoralama${s.pages.unpublishedChanges ? ` · ${s.pages.unpublishedChanges} e'lon qilinmagan o'zgarish` : ""}`, href: "/pages", icon: "file" as IconName, perm: "pages.read" }] : []),
        ...(s.news ? [{ label: "Yangiliklar", value: s.news.total, sub: `${s.news.published} chop etilgan · 30 kunda ${s.news.last30d}`, href: "/news", icon: "fileText" as IconName, perm: "news.read" }] : []),
        ...(s.programs ? [{ label: "Ta'lim dasturlari", value: s.programs.bachelor + s.programs.master, sub: `${s.programs.bachelor} bakalavriat · ${s.programs.master} magistratura`, href: "/programs", icon: "calendar" as IconName, perm: "programs.read" }] : []),
        ...(s.leads ? [{ label: "Yangi arizalar", value: s.leads.new, sub: `bugun ${s.leads.today} · ishlanmoqda ${s.leads.inProgress} · jami ${s.leads.total}`, href: "/leads?f.status=new", icon: "inbox" as IconName, perm: "leads.read" }] : []),
      ] as Tile[]).filter((t) => can(t.perm))
    : [];
  const quickActions = [
    { href: "/leads?f.status=new", label: "Yangi arizalar", perm: "leads.read" },
    { href: "/news?new=1", label: "Yangilik qo'shish", perm: "news.create" },
    { href: "/pages", label: "Sahifani tahrirlash", perm: "pages.read" },
    { href: "/navigation", label: "Menyuni o'zgartirish", perm: "navigation.read" },
    { href: "/home", label: "Bosh sahifa", perm: "home.read" },
    { href: "/ui-strings?group=home", label: "Interfeys matnlari", perm: "ui.read" },
  ].filter((x) => can(x.perm));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-fg">Assalomu alaykum, {session.user.name.split(" ")[0]}</h1>
          <p className="text-sm text-muted">Navoiy davlat universiteti sayti — boshqaruv paneli</p>
        </div>
        <a href={siteUrl()} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-medium text-fg hover:bg-hover">
          <Icon name="globe" size={16} /> Saytni ochish ↗
        </a>
      </div>

      {error ? (
        <Card title="Statistika yuklanmadi">
          <p className="text-sm text-danger-fg">{error}</p>
        </Card>
      ) : null}

      {tiles.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => (
            <Link key={t.label} href={t.href} className="rounded-panel focus-visible:outline-2 focus-visible:outline-[var(--mk-ring)]">
              <Stat label={t.label} value={t.value} icon={t.icon} className="h-full transition-colors hover:border-line-strong">
                <p className="mt-1 text-xs text-subtle">{t.sub}</p>
              </Stat>
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-2">
        {can("leads.read") && (
          <Card
            title="Oxirgi arizalar"
            actions={
              <Link href="/leads" className="text-xs text-[var(--mk-link)] hover:underline">
                Hammasi →
              </Link>
            }
            padding="none"
          >
            {!s || s.recentLeads.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted">{s ? "Hali ariza yo'q" : "—"}</p>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {s.recentLeads.map((l) => (
                  <li key={l.id}>
                    <Link href={`/leads?open=${l.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-hover">
                      <span className="font-mono text-xs text-muted">{l.number}</span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{l.name}</span> <span className="text-subtle">· {l.phone}</span>
                      </span>
                      <span className="hidden text-xs text-subtle sm:inline">{LEAD_KIND_LABEL[l.kind] ?? l.kind}</span>
                      <Badge tone={TONE[LEAD_STATUS_META[l.status]?.tone ?? "gray"]}>{LEAD_STATUS_META[l.status]?.label ?? l.status}</Badge>
                      <span className="w-24 text-right text-xs text-subtle">{formatRelative(new Date(l.createdAt))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {can("audit.read") && (
          <Card
            title="Oxirgi o'zgarishlar"
            actions={
              <Link href="/audit" className="text-xs text-[var(--mk-link)] hover:underline">
                Audit →
              </Link>
            }
            padding="none"
          >
            {!s || s.recentAudit.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted">{s ? "Hali o'zgarish yo'q" : "—"}</p>
            ) : (
              <ul className="divide-y divide-line-subtle">
                {s.recentAudit.map((a) => (
                  <li key={String(a.id)} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{a.actorName || a.actorLabel || "Tizim"}</span> {AUDIT_ENTITY[a.entity] ?? a.entity} {formatAuditAction(a.action)}
                      {a.entityId ? <span className="ml-1 font-mono text-xs text-subtle">{String(a.entityId).slice(0, 24)}</span> : null}
                    </span>
                    <span className="text-xs text-subtle">{formatRelative(new Date(a.at))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {quickActions.length > 0 && (
        <Card title="Tezkor amallar" padding="sm">
          <div className="flex flex-wrap gap-2">
            {quickActions.map((x) => (
              <Link key={x.href} href={x.href} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-sm hover:bg-hover">
                {x.label}
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
