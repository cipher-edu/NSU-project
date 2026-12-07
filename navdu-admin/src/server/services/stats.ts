/** Boshqaruv paneli hisoblari. Ruxsat: dashboard.read; oxirgi arizalar — leads.read, oxirgi audit — audit.read bo'lsa. */
import { desc, eq, isNull, sql } from "drizzle-orm";
import { auditLog, leads, news, pages, programs, users } from "../../db/schema";
import { can, defaultDeps } from "./deps";
import type { Actor } from "./types";

const deps = defaultDeps;
const n = (v: unknown) => Number(v ?? 0);

export type DashboardStats = {
  /** null when the actor has no pages.read */
  pages: { total: number; published: number; draft: number; archived: number; unpublishedChanges: number } | null;
  /** null when the actor has no news.read */
  news: { total: number; published: number; last30d: number } | null;
  /** null when the actor has no programs.read */
  programs: { bachelor: number; master: number; inactive: number } | null;
  /** null when the actor has no leads.read */
  leads: { total: number; new: number; inProgress: number; today: number; last7d: number } | null;
  recentLeads: { id: string; number: string; kind: string; name: string; phone: string; status: string; createdAt: Date }[];
  recentAudit: { id: string; action: string; entity: string; entityId: string | null; actorLabel: string | null; actorName: string | null; at: Date }[];
};

export const statsService = {
  /** Dashboard cards + last 10 leads + last 10 audit entries (sections hidden by permission). */
  async dashboard(actor: Actor): Promise<DashboardStats> {
    deps.authorize(actor, "dashboard.read");
    const db = deps.db();
    const canPages = can(actor, "pages.read");
    const canNews = can(actor, "news.read");
    const canPrograms = can(actor, "programs.read");
    const canLeads = can(actor, "leads.read");
    const canAudit = can(actor, "audit.read");
    const [p, nw, pr, ld, recentLeads, recentAudit] = await Promise.all([
      canPages
        ? db
            .select({
              total: sql<number>`count(*)::int`,
              published: sql<number>`count(*) filter (where ${pages.status} = 'published')::int`,
              draft: sql<number>`count(*) filter (where ${pages.status} = 'draft')::int`,
              archived: sql<number>`count(*) filter (where ${pages.status} = 'archived')::int`,
              changes: sql<number>`count(*) filter (where ${pages.published} is null or ${pages.draft}::text <> ${pages.published}::text)::int`,
            })
            .from(pages)
            .where(isNull(pages.deletedAt))
        : Promise.resolve(null),
      canNews
        ? db
            .select({
              total: sql<number>`count(*)::int`,
              published: sql<number>`count(*) filter (where ${news.isPublished})::int`,
              last30d: sql<number>`count(*) filter (where ${news.date} > now() - interval '30 days')::int`,
            })
            .from(news)
            .where(isNull(news.deletedAt))
        : Promise.resolve(null),
      canPrograms
        ? db
            .select({
              bachelor: sql<number>`count(*) filter (where ${programs.level} = 'bachelor' and ${programs.isActive})::int`,
              master: sql<number>`count(*) filter (where ${programs.level} = 'master' and ${programs.isActive})::int`,
              inactive: sql<number>`count(*) filter (where not ${programs.isActive})::int`,
            })
            .from(programs)
            .where(isNull(programs.deletedAt))
        : Promise.resolve(null),
      canLeads
        ? db
            .select({
              total: sql<number>`count(*)::int`,
              new: sql<number>`count(*) filter (where ${leads.status} = 'new')::int`,
              inProgress: sql<number>`count(*) filter (where ${leads.status} = 'in_progress')::int`,
              today: sql<number>`count(*) filter (where (${leads.createdAt} at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date)::int`,
              last7d: sql<number>`count(*) filter (where ${leads.createdAt} > now() - interval '7 days')::int`,
            })
            .from(leads)
            .where(isNull(leads.deletedAt))
        : Promise.resolve(null),
      canLeads
        ? db
            .select({ id: leads.id, number: leads.number, kind: leads.kind, name: leads.name, phone: leads.phone, status: leads.status, createdAt: leads.createdAt })
            .from(leads)
            .where(isNull(leads.deletedAt))
            .orderBy(desc(leads.createdAt))
            .limit(10)
        : Promise.resolve([]),
      canAudit
        ? db
            .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, actorLabel: auditLog.actorLabel, actorName: users.name, at: auditLog.at })
            .from(auditLog)
            .leftJoin(users, eq(users.id, auditLog.actorId))
            .orderBy(desc(auditLog.at))
            .limit(10)
        : Promise.resolve([]),
    ]);
    const l = ld?.[0];
    return {
      pages: p ? { total: n(p[0]?.total), published: n(p[0]?.published), draft: n(p[0]?.draft), archived: n(p[0]?.archived), unpublishedChanges: n(p[0]?.changes) } : null,
      news: nw ? { total: n(nw[0]?.total), published: n(nw[0]?.published), last30d: n(nw[0]?.last30d) } : null,
      programs: pr ? { bachelor: n(pr[0]?.bachelor), master: n(pr[0]?.master), inactive: n(pr[0]?.inactive) } : null,
      leads: l ? { total: n(l.total), new: n(l.new), inProgress: n(l.inProgress), today: n(l.today), last7d: n(l.last7d) } : null,
      recentLeads,
      recentAudit,
    };
  },
};
