/**
 * Current actor for Server Actions / Route Handlers.
 *   const actor = await currentActor();          // 401 if no session, 403 if password change required
 *   await newsService.update(actor, id, input);  // service checks permission + audit + revalidate
 */
import "server-only";
import { AuthError, getRequestInfo, requireUser } from "../auth";
import { actorFromUser } from "./deps";
import type { Actor } from "./types";

export async function currentActor(opts: { requestId?: string } = {}): Promise<Actor> {
  const s = await requireUser();
  if (s.user.mustChangePassword) throw new AuthError("FORBIDDEN", "Avval parolni almashtiring", "PASSWORD_CHANGE_REQUIRED");
  const info = await getRequestInfo().catch(() => ({ ip: null as string | null }));
  return actorFromUser(s.user, { ip: info.ip, requestId: opts.requestId });
}
