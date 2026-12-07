import { randomUUID } from "node:crypto";
import { coerceAppError } from "./errors";
import { toErrorResponse } from "./response";

export type Params = Record<string, string | string[]>;

export type RouteContext<P extends Params = Params> = { params: Promise<P> };

export type HandlerArgs<P extends Params> = {
  req: Request;
  params: P;
  requestId: string;
  url: URL;
};

export type RouteHandler<P extends Params> = (args: HandlerArgs<P>) => Promise<Response> | Response;

const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

export function newRequestId(req?: Request): string {
  // Only trust an incoming id from our own proxy (TRUST_PROXY=1) and only if it looks safe.
  const incoming = process.env.TRUST_PROXY === "1" ? req?.headers.get("x-request-id") : null;
  return incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
}

export function logServerError(requestId: string, req: Request, e: unknown) {
  let path = "";
  try {
    path = new URL(req.url).pathname;
  } catch {
    /* */
  }
  const err = e instanceof Error ? { name: e.name, message: e.message, stack: e.stack } : { value: String(e) };
  const line = JSON.stringify({ level: "error", time: new Date().toISOString(), requestId, method: req.method, path, err });
  if (typeof process !== "undefined" && process.stderr?.write) process.stderr.write(`[api] ${line}\n`);
}

/**
 * Wraps a Next.js route handler: resolves params, assigns a request id (X-Request-Id),
 * converts thrown AppErrors to the error envelope and unknown errors to a generic 500
 * (stack is logged server-side only, never returned).
 */
export function route<P extends Params = Params>(handler: RouteHandler<P>) {
  return async function wrapped(req: Request, ctx: RouteContext<P>): Promise<Response> {
    const requestId = newRequestId(req);
    try {
      const params = ((await ctx?.params) ?? {}) as P; // ctx may be absent when called internally
      const res = await handler({ req, params, requestId, url: new URL(req.url) });
      if (!res.headers.has("X-Request-Id")) {
        try {
          res.headers.set("X-Request-Id", requestId);
        } catch {
          /* immutable headers (e.g. Response.redirect) */
        }
      }
      return res;
    } catch (e) {
      if (!coerceAppError(e)) logServerError(requestId, req, e);
      return toErrorResponse(e, requestId);
    }
  };
}
