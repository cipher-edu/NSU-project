"use server";
/** Yangi arizalar signali (har admin sahifasida so'raladi: template.tsx → SignalCenter). Faqat xizmatlar orqali. */
import { hasPermission } from "@/server/rbac";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { crud } from "./svc";

export type SignalItem = { id: string; kind: "lead"; title: string; subtitle: string; createdAt: string; href: string };
export type Signals = { enabled: boolean; newLeads: number; items: SignalItem[] };

export async function getSignals(): Promise<ActionResult<Signals>> {
  return run(async (actor, session) => {
    const out: Signals = { enabled: hasPermission(session.user.role, "leads.read"), newLeads: 0, items: [] };
    if (!out.enabled) return out;
    const r = await crud("leads").list(actor, { page: 1, size: 8, sort: [{ field: "createdAt", dir: "desc" }], filter: { status: "new" } });
    out.newLeads = r.meta.total;
    for (const l of r.data as { id: string; number: string; name: string; phone: string; createdAt: Date | string }[])
      out.items.push({ id: l.id, kind: "lead", title: `${l.number} · ${l.name}`, subtitle: l.phone, createdAt: new Date(l.createdAt).toISOString(), href: `/leads?open=${l.id}` });
    return out;
  });
}
