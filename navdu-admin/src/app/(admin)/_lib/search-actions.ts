"use server";
/** ⌘K global qidiruv: sahifalar, yangiliklar, dasturlar, arizalar — ro'yxat xizmatlari orqali (RBAC xizmatda). */
import { hasPermission, type Permission } from "@/server/rbac";
import { pagesService } from "@/server/services/pages";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { crud } from "./svc";

export type SearchHit = { id: string; kind: "page" | "news" | "program" | "lead"; label: string; sub: string; href: string };

const uz = (v: unknown) => (v && typeof v === "object" ? ((v as { uz?: string }).uz ?? "") : typeof v === "string" ? v : "");

export async function globalSearch(query: string): Promise<ActionResult<SearchHit[]>> {
  return run(async (actor, session) => {
    const q = String(query ?? "").trim().slice(0, 100);
    if (q.length < 2) return [];
    const can = (p: string) => hasPermission(session.user.role, p as Permission);
    const lq = (size: number) => ({ page: 1, size, q, sort: [], filter: {} });
    const safe = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
    const out = await Promise.all([
      can("pages.read")
        ? safe(pagesService.list(actor, lq(5)).then((r) => r.data.map((p) => ({ id: p.id, kind: "page" as const, label: p.title || p.path, sub: p.path, href: `/pages/${p.id}` }))))
        : [],
      can("news.read")
        ? safe(crud("news").list(actor, lq(5)).then((r) => (r.data as { id: string; title: unknown; date: string; tag: string }[]).map((n) => ({ id: n.id, kind: "news" as const, label: uz(n.title) || "(sarlavhasiz)", sub: `${String(n.date).slice(0, 10)} · ${n.tag ?? ""}`, href: `/news?open=${n.id}` }))))
        : [],
      can("programs.read")
        ? safe(crud("programs").list(actor, lq(5)).then((r) => (r.data as { id: string; code: string; level: string; data: Record<string, { name?: string }> }[]).map((p) => ({ id: p.id, kind: "program" as const, label: p.data?.uz?.name ?? p.code, sub: `${p.code} · ${p.level === "master" ? "Magistratura" : "Bakalavriat"}`, href: `/programs/${p.id}` }))))
        : [],
      can("leads.read")
        ? safe(crud("leads").list(actor, lq(4)).then((r) => (r.data as { id: string; number: string; name: string; phone: string }[]).map((l) => ({ id: l.id, kind: "lead" as const, label: `${l.number} · ${l.name}`, sub: l.phone, href: `/leads?open=${l.id}` }))))
        : [],
    ]);
    return out.flat();
  });
}
