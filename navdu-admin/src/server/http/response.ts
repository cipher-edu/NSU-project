import { AppError, coerceAppError, type ErrorCode, type FieldErrors, STATUS_BY_CODE } from "./errors";

export type ListMeta = { page: number; size: number; total: number };
export type DataEnvelope<T> = { data: T };
export type ListEnvelope<T> = { data: T[]; meta: ListMeta };
export type ErrorEnvelope = {
  error: { code: ErrorCode; message: string; fields?: FieldErrors; requestId?: string; [k: string]: unknown };
};

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

function withHeaders(init?: ResponseInit, extra?: Record<string, string>): Headers {
  const h = new Headers(init?.headers);
  for (const [k, v] of Object.entries(JSON_HEADERS)) if (!h.has(k)) h.set(k, v);
  if (extra) for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return h;
}

export function json(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), { ...init, headers: withHeaders(init) });
}

export function ok<T>(data: T, init?: ResponseInit): Response {
  return json({ data } satisfies DataEnvelope<T>, { status: 200, ...init });
}

export function created<T>(data: T, init?: ResponseInit): Response {
  return json({ data } satisfies DataEnvelope<T>, { ...init, status: 201 });
}

export function list<T>(data: T[], meta: ListMeta, init?: ResponseInit): Response {
  return json({ data, meta } satisfies ListEnvelope<T>, { status: 200, ...init });
}

export function noContent(init?: ResponseInit): Response {
  return new Response(null, { ...init, status: 204 });
}

export function errorBody(err: AppError, requestId?: string): ErrorEnvelope {
  return {
    error: {
      ...(err.details ?? {}),
      code: err.code,
      message: err.message,
      ...(err.fields && Object.keys(err.fields).length ? { fields: err.fields } : {}),
      ...(requestId ? { requestId } : {}),
    },
  };
}

/** Converts anything thrown into a safe error response. Unknown errors → 500 with a generic message. */
export function toErrorResponse(e: unknown, requestId?: string): Response {
  const err = coerceAppError(e) ?? new AppError("INTERNAL", "Ichki xatolik");
  // A1-03: error responses are never cached (admin and public)
  const headers: Record<string, string> = { "Cache-Control": "no-store, private", ...(err.headers ?? {}) };
  if (requestId) headers["X-Request-Id"] = requestId;
  return new Response(JSON.stringify(errorBody(err, requestId)), {
    status: STATUS_BY_CODE[err.code],
    headers: withHeaders(undefined, headers),
  });
}
