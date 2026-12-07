/**
 * Bridge to auth/rbac/audit. Concrete services use `defaultDeps`.
 */
import "server-only";
import { db } from "../../db/client";
import { hasPermission, isRole } from "../rbac";
import { audit } from "../security/audit";
import { ForbiddenError } from "../http/errors";
import { revalidateSite } from "./revalidate";
import type { Actor, Db, ServiceDeps } from "./types";

export const defaultDeps: ServiceDeps = {
  revalidate() {
    revalidateSite();
  },
  authorize(actor: Actor, permission: string) {
    if (actor.system) return;
    if (!isRole(actor.role) || !hasPermission(actor.role, permission)) throw new ForbiddenError();
  },
  async audit(entry, tx) {
    await audit(
      {
        actor: entry.actor ? { id: entry.actor } : null,
        actorLabel: entry.actor ? null : "system",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        before: entry.before,
        after: entry.after,
        ip: entry.ip ?? null,
      },
      (tx ?? db) as unknown as Parameters<typeof audit>[1],
    );
  },
  db: () => db as unknown as Db,
};

/** Actor from the session user (`SessionContext.user`). Extra fields (e.g. legacy `tenantIds`) are ignored. */
export function actorFromUser(user: { id: string; login?: string | null; role: string }, extra: { ip?: string | null; requestId?: string } = {}): Actor {
  return { userId: user.id, login: user.login ?? null, role: user.role, ip: extra.ip ?? null, requestId: extra.requestId };
}

/** For public endpoints / jobs: no permission checks. Use with care. */
export function systemActor(extra: { ip?: string | null; requestId?: string } = {}): Actor {
  return { userId: null, role: "system", system: true, ip: extra.ip ?? null, requestId: extra.requestId };
}

/** True when the actor has the permission (no throw). */
export function can(actor: Actor, permission: string): boolean {
  try {
    defaultDeps.authorize(actor, permission);
    return true;
  } catch {
    return false;
  }
}
