"use server";
import { revalidatePath } from "next/cache";
import { hasPermission } from "@/server/rbac";
import { AuthError } from "@/server/auth";
import { setUserPassword } from "@/server/auth/account";
import { generatePassword } from "@/server/auth/password";
import { revokeAllUserSessions } from "@/server/auth/session";
import { audit } from "@/server/security/audit";
import { ValidationError } from "@/server/http/errors";
import type { ActionResult } from "@/components/admin/types";
import { run } from "./action";
import { users } from "./svc";

const usersWriteService = users.write;

const UUID = /^[0-9a-f-]{36}$/i;

/** Vaqtinchalik parol generatsiya qilib o'rnatadi; parol faqat javobda bir marta qaytadi (logga yozilmaydi). */
export async function resetUserPassword(userId: string): Promise<ActionResult<{ password: string }>> {
  return run(async (actor, session) => {
    if (!hasPermission(session.user.role, "users.update")) throw new AuthError("FORBIDDEN");
    if (!UUID.test(userId)) throw new ValidationError("Identifikator noto'g'ri");
    if (userId === session.user.id) throw new ValidationError("O'z parolingizni “Parolni almashtirish” sahifasida o'zgartiring");
    const password = generatePassword(16);
    const r = await setUserPassword(userId, password, { actor: { id: session.user.id }, mustChangePassword: true, ip: actor.ip });
    if (!r.ok) throw new ValidationError(r.error);
    return { password };
  });
}

export async function revokeUserSessions(userId: string): Promise<ActionResult<{ count: number }>> {
  const r = await run(async (actor, session) => {
    if (!hasPermission(session.user.role, "users.update")) throw new AuthError("FORBIDDEN");
    if (!UUID.test(userId)) throw new ValidationError("Identifikator noto'g'ri");
    const count = await revokeAllUserSessions(userId, userId === session.user.id ? session.sessionId : undefined);
    await audit({ actor: { id: session.user.id }, action: "auth.sessions.revoke", entity: "users", entityId: userId, ip: actor.ip });
    return { count };
  });
  if (r.ok) revalidatePath("/users");
  return r;
}

export type UserInput = { name: string; login: string; email: string | null; role: string };

/** Yangi foydalanuvchi: parol serverda generatsiya qilinadi va faqat javobda bir marta qaytadi. */
export async function createUser(input: UserInput): Promise<ActionResult<{ id: string; password: string }>> {
  const r = await run(async (actor, session) => {
    if (!hasPermission(session.user.role, "users.create")) throw new AuthError("FORBIDDEN");
    const password = generatePassword(16);
    const u = (await usersWriteService.create(actor, { ...input, email: input.email || null, password, mustChangePassword: true })) as { id: string };
    return { id: u.id, password };
  });
  if (r.ok) revalidatePath("/users");
  return r;
}

export async function updateUser(id: string, patch: Partial<UserInput> & { status?: "active" | "disabled"; updatedAt?: string }): Promise<ActionResult<{ id: string }>> {
  const r = await run(async (actor, session) => {
    if (!hasPermission(session.user.role, "users.update")) throw new AuthError("FORBIDDEN");
    // login is immutable after creation
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { login, ...rest } = patch;
    if ("email" in rest) rest.email = rest.email || null;
    const u = (await usersWriteService.update(actor, id, rest)) as { id: string };
    return { id: u.id };
  });
  if (r.ok) revalidatePath("/users");
  return r;
}
