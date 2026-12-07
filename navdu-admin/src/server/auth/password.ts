/**
 * Parollar: node:crypto scrypt (native modul yo'q), har foydalanuvchiga alohida tuz,
 * timing-safe solishtirish. Format: `scrypt$N$r$p$<salt b64url>$<hash b64url>`.
 */
import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const N = 1 << 15; // 32768
const R = 8;
const P = 1;
const KEYLEN = 64;
const SALT_BYTES = 16;
const MAXMEM = 128 * N * R * 2; // 64 MiB

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 256;

function scrypt(password: string, salt: Buffer, keylen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length === 0 || password.length > PASSWORD_MAX) {
    throw new Error("Invalid password length");
  }
  const salt = randomBytes(SALT_BYTES);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** Noto'g'ri format yoki uzunlik — false (hech qachon throw qilmaydi). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (typeof password !== "string" || password.length === 0 || password.length > PASSWORD_MAX) return false;
  const parts = typeof stored === "string" ? stored.split("$") : [];
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  // Ma'lumotlar bazasidagi parametrlar bilan DoS qilib bo'lmasin.
  if (!Number.isInteger(n) || n < 1024 || n > 1 << 17 || (n & (n - 1)) !== 0) return false;
  if (!Number.isInteger(r) || r < 1 || r > 16 || !Number.isInteger(p) || p < 1 || p > 4) return false;
  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (salt.length < 8 || expected.length < 32) return false;
  try {
    const key = await scrypt(password, salt, expected.length, { N: n, r, p, maxmem: 128 * n * r * 2 });
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

/** Saqlangan hash joriy parametrlardan zaifroq bo'lsa true (kirishda qayta hashlash uchun). */
export function needsRehash(stored: string): boolean {
  const parts = stored.split("$");
  return parts[0] !== "scrypt" || Number(parts[1]) < N || Number(parts[2]) < R;
}

/**
 * Foydalanuvchi topilmaganda ham bir xil vaqt sarflash uchun soxta hash (taymingdan login borligini bilib bo'lmasin).
 * Jarayon ichida bir marta hisoblanadi.
 */
let dummy: Promise<string> | null = null;
export function dummyHash(): Promise<string> {
  return (dummy ??= hashPassword(randomBytes(18).toString("base64url")));
}

export type PolicyResult = { ok: true } | { ok: false; error: string };

/** Siyosat: kamida 10 belgi, ko'pi 256; login/ismni o'z ichiga olmasin; bitta belgidan iborat bo'lmasin. */
export function checkPasswordPolicy(password: string, ctx: { login?: string; name?: string } = {}): PolicyResult {
  if (typeof password !== "string" || password.length < PASSWORD_MIN) {
    return { ok: false, error: `Parol kamida ${PASSWORD_MIN} belgidan iborat bo'lishi kerak` };
  }
  if (password.length > PASSWORD_MAX) return { ok: false, error: `Parol ${PASSWORD_MAX} belgidan oshmasin` };
  if (/^(.)\1*$/.test(password)) return { ok: false, error: "Parol juda oddiy" };
  const lower = password.toLowerCase();
  for (const v of [ctx.login, ctx.name]) {
    const s = v?.trim().toLowerCase();
    if (s && s.length >= 3 && lower.includes(s)) return { ok: false, error: "Parolda login yoki ism bo'lmasin" };
  }
  return { ok: true };
}

/** Kuchli tasodifiy parol (bootstrap uchun): 20 belgi, aniq bo'lmagan belgilarsiz. */
export function generatePassword(length = 20): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789-_!@#%";
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[randomInt(alphabet.length)];
  return out;
}

/** T2-12: yangi parol va uning takrori serverda tekshiriladi. null — mos. */
export function checkPasswordConfirm(newPassword: unknown, confirm: unknown): string | null {
  if (typeof confirm !== "string" || confirm.length === 0) return "Yangi parolni takrorlang";
  if (typeof newPassword !== "string" || newPassword !== confirm) return "Parollar mos kelmadi";
  return null;
}
