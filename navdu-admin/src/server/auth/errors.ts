/** Auth xatolari. B3 API qatlami `code`/`status` ni `{ error: { code, message } }` ga aylantiradi. */
export type AuthErrorCode = "UNAUTHORIZED" | "FORBIDDEN";

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  readonly status: 401 | 403;
  /** Masalan "PASSWORD_CHANGE_REQUIRED" — UI yo'naltirish uchun. */
  readonly reason?: string;

  constructor(code: AuthErrorCode, message?: string, reason?: string) {
    super(message ?? (code === "UNAUTHORIZED" ? "Avval tizimga kiring" : "Bu amal uchun ruxsat yo'q"));
    this.name = "AuthError";
    this.code = code;
    this.status = code === "UNAUTHORIZED" ? 401 : 403;
    this.reason = reason;
  }
}

export function isAuthError(e: unknown): e is AuthError {
  return e instanceof AuthError;
}
