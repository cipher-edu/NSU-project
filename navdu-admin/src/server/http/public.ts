/**
 * Public API (site) helpers: CORS for SITE_ORIGINS only, and the hardened POST pipeline
 * (Origin allowlist → IP block → rate limit → size limit → IDS → zod) using B2's security module.
 */
import "server-only";
import type { z } from "zod";
import {
  alertGlobalLimit,
  allowedOrigins,
  clientIp,
  countAccepted,
  detectAttack,
  hitRateLimit,
  isBlocked,
  MAX_BODY_BYTES,
  originAllowed,
  recordIncident,
  requestMeta,
  type DetectOptions,
  type RequestMeta,
} from "../security";
import { ForbiddenError, PayloadTooLargeError, RateLimitError, ValidationError } from "./errors";
import { route, type HandlerArgs, type Params } from "./handler";
import { parseInput, readJson } from "./validation";

/** CORS headers: only for allowlisted origins (no wildcard, no credentials). */
export function corsHeaders(req: Request, methods = "GET, POST, OPTIONS", opts: { vary?: boolean } = {}): Record<string, string> {
  const origin = req.headers.get("origin");
  const h: Record<string, string> = opts.vary === false ? {} : { Vary: "Origin" };
  if (origin && allowedOrigins().has(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = methods;
    h["Access-Control-Allow-Headers"] = "Content-Type, If-None-Match, Idempotency-Key";
    h["Access-Control-Expose-Headers"] = "ETag, X-Request-Id";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}

function withCors(req: Request, res: Response, methods?: string): Response {
  for (const [k, v] of Object.entries(corsHeaders(req, methods))) {
    try {
      if (k === "Vary") {
        const cur = (res.headers.get("Vary") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        for (const x of v.split(",").map((y) => y.trim())) if (!cur.some((c) => c.toLowerCase() === x.toLowerCase())) cur.push(x);
        res.headers.set("Vary", cur.join(", "));
      } else res.headers.set(k, v);
    } catch {
      /* immutable */
    }
  }
  return res;
}

/** OPTIONS preflight handler for public routes. */
export function preflight(methods = "GET, POST, OPTIONS") {
  return (req: Request) => {
    const origin = req.headers.get("origin");
    if (origin && !allowedOrigins().has(origin)) return new Response(null, { status: 403, headers: { Vary: "Origin" } });
    return new Response(null, { status: 204, headers: corsHeaders(req, methods) });
  };
}

/** Public GET wrapper: errors → envelope, CORS added. */
export function publicGet<P extends Params = Params>(handler: (args: HandlerArgs<P>) => Promise<Response> | Response) {
  const inner = route<P>(handler);
  return async (req: Request, ctx: { params: Promise<P> }) => withCors(req, await inner(req, ctx), "GET, OPTIONS");
}

export type PublicPostArgs<T> = HandlerArgs<Params> & { body: T; ip: string; meta: RequestMeta; userAgent: string | null };

/**
 * Public POST pipeline. Order matters: cheap checks first; any detected attack is recorded
 * (B2 blocks the IP after repeated incidents) and answered with a generic 400.
 */
export function publicPost<S extends z.ZodType>(opts: {
  bucket: string;
  schema: S;
  detect: DetectOptions;
  maxBytes?: number;
  /** When true, handler calls `spendBudget()` itself (so honeypots/duplicates don't drain the global budget). */
  manualGlobalCount?: boolean;
  handler: (args: PublicPostArgs<z.output<S>> & { spendBudget: () => void }) => Promise<Response> | Response;
}) {
  const inner = route(async (args) => {
    const { req } = args;
    const ip = clientIp(req);
    const meta = requestMeta(req, ip);
    if (!originAllowed(req)) {
      void recordIncident({ kind: "Origin", field: "origin", sample: meta.origin }, meta, false).catch(() => {});
      throw new ForbiddenError("Ruxsat etilmagan manba");
    }
    if (await isBlocked(ip)) throw new RateLimitError("So'rovlar vaqtincha cheklangan", 3600);
    // A2-01 (B2 helpers): per-IP limit + "is the global budget full" check BEFORE validation (does not count) …
    const rl = hitRateLimit(ip, opts.bucket);
    if (rl === "global") {
      void alertGlobalLimit(meta, opts.bucket).catch(() => {});
      throw new RateLimitError(undefined, 600);
    }
    if (rl === "ip") {
      void recordIncident({ kind: "Rate-limit", field: "-", sample: opts.bucket }, meta, false).catch(() => {});
      throw new RateLimitError(undefined, 60);
    }
    let raw: unknown;
    try {
      raw = await readJson(req, { maxBytes: opts.maxBytes ?? MAX_BODY_BYTES });
    } catch (e) {
      if (e instanceof PayloadTooLargeError) void recordIncident({ kind: "Katta so‘rov", field: "(body)", sample: req.headers.get("content-length") ?? "" }, meta).catch(() => {});
      throw e;
    }
    const hit = detectAttack(raw as Record<string, unknown>, opts.detect);
    if (hit) {
      await recordIncident(hit, meta).catch(() => {});
      throw new ValidationError("So'rov rad etildi");
    }
    const body = parseInput(opts.schema, raw);
    const spendBudget = () => {
      if (countAccepted(opts.bucket) === "global") {
        void alertGlobalLimit(meta, opts.bucket).catch(() => {});
        throw new RateLimitError(undefined, 600);
      }
    };
    // … and only well-formed, accepted requests spend the site-wide budget (junk can't block real customers)
    if (!opts.manualGlobalCount) spendBudget();
    return opts.handler({ ...args, body, ip, meta, userAgent: meta.userAgent || null, spendBudget });
  });
  return async (req: Request) => withCors(req, await inner(req, { params: Promise.resolve({}) }), "POST, OPTIONS");
}
