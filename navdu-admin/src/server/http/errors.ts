/**
 * Typed application errors → HTTP status. Thrown by services; mapped to the
 * `{ error: { code, message, fields? } }` envelope by `toErrorResponse`.
 * Messages are safe to show to clients (never include stack/SQL/internal detail).
 */

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "CONFLICT"
  | "RATE_LIMIT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  /** public hotel booking: a night of the stay is closed / fully booked (409) */
  | "unavailable"
  /** public order/booking: section switched off in Sozlamalar → "Tez kunda" (403) */
  | "closed"
  | "INTERNAL";

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMIT: 429,
  unavailable: 409,
  closed: 403,
  INTERNAL: 500,
};

export type FieldErrors = Record<string, string>;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fields?: FieldErrors;
  /** Extra non-sensitive detail for the client (e.g. current version on conflict). */
  readonly details?: Record<string, unknown>;
  readonly headers?: Record<string, string>;

  constructor(
    code: ErrorCode,
    message: string,
    opts: { fields?: FieldErrors; details?: Record<string, unknown>; headers?: Record<string, string>; cause?: unknown } = {},
  ) {
    super(message, opts.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = new.target.name;
    this.code = code;
    this.fields = opts.fields;
    this.details = opts.details;
    this.headers = opts.headers;
  }

  get status(): number {
    return STATUS_BY_CODE[this.code];
  }
}

export class ValidationError extends AppError {
  constructor(message = "Ma'lumotlar noto'g'ri", fields?: FieldErrors) {
    super("VALIDATION", message, { fields });
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Topilmadi") {
    super("NOT_FOUND", message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Ruxsat yo'q") {
    super("FORBIDDEN", message);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = "Avval tizimga kiring") {
    super("UNAUTHORIZED", message);
  }
}
export class ConflictError extends AppError {
  constructor(message = "Yozuv boshqa foydalanuvchi tomonidan o'zgartirilgan", details?: Record<string, unknown>) {
    super("CONFLICT", message, { details });
  }
}
export class RateLimitError extends AppError {
  constructor(message = "So'rovlar juda ko'p, keyinroq urinib ko'ring", retryAfterSec?: number) {
    super("RATE_LIMIT", message, retryAfterSec ? { headers: { "Retry-After": String(retryAfterSec) } } : {});
  }
}
export class PayloadTooLargeError extends AppError {
  constructor(message = "So'rov hajmi juda katta") {
    super("PAYLOAD_TOO_LARGE", message);
  }
}
export class UnsupportedMediaTypeError extends AppError {
  constructor(message = "Fayl turi qo'llab-quvvatlanmaydi") {
    super("UNSUPPORTED_MEDIA_TYPE", message);
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

/**
 * Duck-typed mapping for errors thrown by other modules (e.g. B2's auth/rbac)
 * that carry a `code` from our vocabulary but are not AppError instances.
 */
export function coerceAppError(e: unknown): AppError | null {
  if (e instanceof AppError) return e;
  if (e && typeof e === "object" && "code" in e && typeof (e as { code: unknown }).code === "string") {
    const code = (e as { code: string }).code as ErrorCode;
    if (code in STATUS_BY_CODE && code !== "INTERNAL") {
      const msg = (e as { message?: unknown }).message;
      const reason = (e as { reason?: unknown }).reason;
      return new AppError(code, typeof msg === "string" && msg ? msg : code, typeof reason === "string" ? { details: { reason } } : {});
    }
  }
  // Postgres unique violation → 409 (no SQL detail leaked).
  const pg = pgCode(e);
  if (pg === "23505") return new ConflictError("Bunday yozuv allaqachon mavjud");
  if (pg === "23503") return new ValidationError("Bog'langan yozuv topilmadi yoki ishlatilmoqda");
  if (pg === "22P02") return new ValidationError("Identifikator noto'g'ri");
  return null;
}

function pgCode(e: unknown): string | undefined {
  for (let cur: unknown = e, i = 0; cur && i < 4; i++) {
    if (typeof cur === "object" && "code" in cur && typeof (cur as { code: unknown }).code === "string") {
      const c = (cur as { code: string }).code;
      if (/^[0-9A-Z]{5}$/.test(c)) return c;
    }
    cur = (cur as { cause?: unknown }).cause;
  }
  return undefined;
}
