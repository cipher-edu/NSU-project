import type { Config } from "drizzle-kit";

// .env.local / .env dan DATABASE_URL (bo'lsa). `generate` ulanishsiz ishlaydi.
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile?.(f);
  } catch {
    /* fayl yo'q */
  }
}

export default {
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(process.env.DATABASE_URL ? { dbCredentials: { url: process.env.DATABASE_URL } } : { driver: "pglite", dbCredentials: { url: ".data/pglite" } }),
} satisfies Config;
