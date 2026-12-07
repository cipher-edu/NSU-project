"use server";
/**
 * Login/logout/parol almashtirish Server Actions (D2 login sahifasi uchun).
 * Imzolar docs/board/B2.md da e'lon qilingan — o'zgartirishdan oldin D2 bilan kelishing.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { audit } from "../security/audit";
import { changeOwnPassword } from "./account";
import { SESSION_COOKIE } from "./constants";
import { getRequestInfo, getSession } from "./index";
import { attemptLogin, LOGIN_ERROR } from "./login";
import { checkPasswordConfirm } from "./password";
import { safeNextPath } from "./redirect";
import { clearedSessionCookie, createSession, revokeSessionToken, sessionCookie } from "./session";

export type AuthFormState =
  | null
  | { ok: false; error: string; fields?: Partial<Record<"login" | "password" | "currentPassword" | "newPassword" | "confirm", string>> };

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const login = formData.get("login");
  const password = formData.get("password");
  if (typeof login !== "string" || !login.trim() || typeof password !== "string" || !password) {
    return {
      ok: false,
      error: LOGIN_ERROR,
      fields: {
        ...(typeof login !== "string" || !login.trim() ? { login: "Loginni kiriting" } : {}),
        ...(typeof password !== "string" || !password ? { password: "Parolni kiriting" } : {}),
      },
    };
  }
  const { ip, userAgent } = await getRequestInfo();
  const jar = await cookies();
  const res = await attemptLogin({ login, password, ip, userAgent, previousToken: jar.get(SESSION_COOKIE)?.value ?? null });
  if (!res.ok) return { ok: false, error: res.error };

  jar.set(sessionCookie(res.token, res.expiresAt));
  redirect(res.mustChangePassword ? "/account/password" : safeNextPath(formData.get("next")));
}

export async function logoutAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const session = await getSession();
  await revokeSessionToken(token);
  if (session) {
    const { ip, userAgent } = await getRequestInfo();
    await audit({ actor: session.user, action: "auth.logout", entity: "users", entityId: session.user.id, ip, userAgent });
  }
  jar.set(clearedSessionCookie());
  redirect("/login");
}

export async function changePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const current = formData.get("currentPassword");
  const next = formData.get("newPassword");
  if (typeof current !== "string" || typeof next !== "string") {
    return { ok: false, error: "Maydonlarni to'ldiring" };
  }
  // T2-12: takror serverda tekshiriladi (forma: name="confirm" yoki "confirmPassword").
  const mismatch = checkPasswordConfirm(next, formData.get("confirm") ?? formData.get("confirmPassword"));
  if (mismatch) return { ok: false, error: mismatch, fields: { confirm: mismatch } };
  const { ip, userAgent } = await getRequestInfo();
  const jar = await cookies();
  // Muvaffaqiyatda BARCHA sessiyalar (joriysi ham) bekor qilinadi va yangi token beriladi (S1-07).
  const res = await changeOwnPassword(session.user.id, current, next, { ip });
  if (!res.ok) {
    if (res.signedOut) {
      jar.set(clearedSessionCookie());
      redirect("/login");
    }
    return { ok: false, error: res.error, fields: { [res.field]: res.error } };
  }
  const fresh = await createSession(session.user.id, { ip, userAgent });
  jar.set(sessionCookie(fresh.token, fresh.expiresAt));
  redirect("/");
}
