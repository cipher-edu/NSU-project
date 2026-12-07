import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/** Drizzle database or transaction (both extend PgDatabase). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<PgQueryResultHKT, any, any>;

/**
 * Who performs a service call. Built from the session in `deps.ts` (`actorFromUser`) / `context.ts` (`currentActor`),
 * or `systemActor()` for seed/jobs/public endpoints.
 */
export type Actor = {
  userId: string | null;
  login?: string | null;
  /** owner | admin | editor | operator | system */
  role: string;
  ip?: string | null;
  requestId?: string;
  /** internal calls (public API, jobs) bypass permission checks */
  system?: boolean;
};

export type AuditEntry = {
  actor: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

/** Cross-cutting dependencies (auth/rbac/audit/revalidate). Injected so tests can fake them. */
export type ServiceDeps = {
  /** Throws ForbiddenError if not allowed. Permission = "<resource>.<action>" (src/server/rbac.ts). */
  authorize(actor: Actor, permission: string): void;
  audit(entry: AuditEntry, tx?: Db): Promise<void>;
  /** Lazily resolved DB (avoid importing the client in pure modules). */
  db(): Db;
  /** Fire-and-forget site cache invalidation after a committed write (optional; absent in unit-test deps). */
  revalidate?(entity: string): void;
};
