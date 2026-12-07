/**
 * Egasi (owner) akkauntini yaratish:
 *   npm run db:owner -- --login owner --name "Ism Familiya" [--email a@b.uz] [--reset]
 * Parol: OWNER_PASSWORD env'dan; bo'lmasa kuchli parol generatsiya qilinadi va FAQAT BIR MARTA stdout'ga chiqariladi
 * (mustChangePassword=true). Parol hech qachon logga/faylga yozilmaydi.
 * --reset: mavjud foydalanuvchi parolini almashtiradi, owner rolini beradi, sessiyalarini bekor qiladi.
 * Ulanish: .env.local/.env dagi DATABASE_URL (seed/connect.ts), aks holda PGlite.
 */
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { auditLog, sessions, users } from "./schema";
import { openDb } from "./seed/connect";
import { checkPasswordPolicy, generatePassword, hashPassword } from "../server/auth/password";

async function main() {
  const { values } = parseArgs({
    options: {
      login: { type: "string" },
      name: { type: "string" },
      email: { type: "string" },
      reset: { type: "boolean", default: false },
    },
    strict: true,
  });
  const login = values.login?.normalize("NFKC").trim().toLowerCase();
  const name = values.name?.trim();
  if (!login || !/^[a-z0-9._@-]{3,60}$/.test(login) || !name) {
    console.error('Foydalanish: npm run db:owner -- --login owner --name "Ism Familiya" [--email a@b.uz] [--reset]');
    return 2;
  }
  const email = values.email?.trim().toLowerCase() || null;

  const fromEnv = process.env.OWNER_PASSWORD;
  const password = fromEnv || generatePassword(20);
  if (fromEnv) {
    const policy = checkPasswordPolicy(fromEnv, { login, name });
    if (!policy.ok) {
      console.error(`OWNER_PASSWORD siyosatga mos emas: ${policy.error}`);
      return 2;
    }
  }
  const passwordHash = await hashPassword(password);
  const mustChangePassword = !fromEnv;

  const o = await openDb();
  try {
    const db = o.db;
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.login, login)).limit(1);
    if (existing && !values.reset) {
      console.error(`"${login}" allaqachon mavjud. Parolni almashtirish uchun --reset qo'shing.`);
      return 1;
    }
    await db.transaction(async (tx) => {
      let userId: string;
      if (existing) {
        await tx
          .update(users)
          .set({ name, role: "owner", status: "active", passwordHash, mustChangePassword, failedLogins: 0, lockedUntil: null, passwordChangedAt: new Date(), ...(email ? { email } : {}) })
          .where(eq(users.id, existing.id));
        await tx.delete(sessions).where(eq(sessions.userId, existing.id));
        userId = existing.id;
      } else {
        const [row] = await tx
          .insert(users)
          .values({ name, login, email, passwordHash, role: "owner", status: "active", mustChangePassword, passwordChangedAt: new Date() })
          .returning({ id: users.id });
        userId = row.id;
      }
      await tx.insert(auditLog).values({
        actorId: null,
        actorLabel: "cli:db:owner",
        action: existing ? "auth.owner.reset" : "auth.owner.create",
        entity: "users",
        entityId: userId,
        after: { login, role: "owner" },
      });
    });

    console.log(`Owner ${existing ? "yangilandi" : "yaratildi"}: ${login}`);
    if (!fromEnv) {
      // Yagona marta ko'rsatiladi — saqlab qo'ying. Birinchi kirishda almashtirish so'raladi.
      process.stdout.write(`Vaqtinchalik parol (bir marta ko'rsatiladi): ${password}\n`);
    }
    return 0;
  } finally {
    await o.close();
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error("Xato:", e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
