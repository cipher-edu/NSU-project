import "server-only";
import type { Permission } from "@/server/rbac";
import { hasPermission } from "@/server/rbac";
import { parseListQuery, type ListQuery } from "@/components/admin/types";
import { loadList, pageActor, toServiceQuery } from "./action";
import { crud } from "./svc";
export { pageActor };

export type SP = Promise<Record<string, string | string[] | undefined>>;

/** Standart ro'yxat sahifasi: sessiya + ruxsat, URL → so'rov, xizmatdan ro'yxat. */
export async function loadCrud<T = Record<string, unknown>>(resource: string, searchParams: SP, perm: Permission, defaults?: Partial<ListQuery>, extraFilter?: Record<string, string>) {
  const { actor, session } = await pageActor(perm);
  const q = parseListQuery(await searchParams, defaults);
  const list = await loadList<T>(() => crud(resource).list(actor, toServiceQuery({ ...q, filter: { ...q.filter, ...extraFilter } })) as Promise<{ data: T[]; meta: { page: number; size: number; total: number } }>, q);
  const role = session.user.role;
  const can = (p: Permission) => hasPermission(role, p);
  return { ...list, q, actor, session, can };
}

/** Bitta yozuv (sahifa uchun); topilmasa notFound(). */
export async function loadOne<T>(resource: string, actor: Awaited<ReturnType<typeof pageActor>>["actor"], id: string): Promise<T> {
  const { notFound } = await import("next/navigation");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  try {
    return JSON.parse(JSON.stringify(await crud(resource).get(actor, id))) as T;
  } catch (e) {
    if ((e as { code?: string }).code === "NOT_FOUND") notFound();
    throw e;
  }
}
