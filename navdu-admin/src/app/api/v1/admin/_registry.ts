import "server-only";
import { NotFoundError } from "@/server/http/errors";
import type { CrudLike } from "@/server/http/crud-routes";
import { crudRegistry } from "@/server/services/resources";

/** Resolves /api/v1/admin/:resource to a CRUD service (404 for unknown names — no prototype keys). */
export function resolveResource(p: { resource: string }): CrudLike {
  const svc = Object.prototype.hasOwnProperty.call(crudRegistry, p.resource) ? crudRegistry[p.resource] : undefined;
  if (!svc) throw new NotFoundError("Resurs topilmadi");
  return svc as unknown as CrudLike;
}
