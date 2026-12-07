/**
 * Admin API route wrapper: session required (401), password-change gate (403), actor passed to handler.
 * Permission/tenant checks happen in the service layer (same path as Server Actions).
 * CSRF/Origin for mutating admin API is enforced by B2's middleware.
 */
import "server-only";
import { adminOriginAllowed } from "../security/ip";
import { currentActor } from "../services/context";
import type { Actor } from "../services/types";
import { NO_STORE } from "./cache";
import { ForbiddenError } from "./errors";
import { route, type HandlerArgs, type Params } from "./handler";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export type AdminHandler<P extends Params> = (args: HandlerArgs<P> & { actor: Actor }) => Promise<Response> | Response;

export function adminRoute<P extends Params = Params>(handler: AdminHandler<P>) {
  return route<P>(async (args) => {
    if (!SAFE_METHODS.has(args.req.method) && !adminOriginAllowed(args.req.headers, args.req.url)) {
      throw new ForbiddenError("Origin tekshiruvidan o'tmadi");
    }
    const actor = await currentActor({ requestId: args.requestId });
    const res = await handler({ ...args, actor });
    if (!res.headers.has("Cache-Control")) {
      try {
        res.headers.set("Cache-Control", NO_STORE);
      } catch {
        /* immutable */
      }
    }
    return res;
  });
}
