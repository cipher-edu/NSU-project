/**
 * Media kutubxonasi: saytdagi mavjud fayllarni (SEED_SOURCE_DIR/public) ro'yxatga oladi, shunda admin
 * "Media" bo'limida va surat tanlash oynasida ko'rinadi. Fayllar nusxalanmaydi — yo'l (`/img/...`) saytdan xizmat qiladi.
 * Idempotent: mavjud yo'l (path unique) o'tkazib yuboriladi, admin tahrirlagan alt/teglar saqlanadi.
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { media } from "../schema";
import type { CliDb } from "./connect";
import { sourceDir } from "./source";

const TYPES: Record<string, { kind: "image" | "document"; mime: string }> = {
  ".webp": { kind: "image", mime: "image/webp" },
  ".png": { kind: "image", mime: "image/png" },
  ".jpg": { kind: "image", mime: "image/jpeg" },
  ".jpeg": { kind: "image", mime: "image/jpeg" },
  ".gif": { kind: "image", mime: "image/gif" },
  ".svg": { kind: "image", mime: "image/svg+xml" },
  ".pdf": { kind: "document", mime: "application/pdf" },
};

/** Papka → kutubxonadagi bo'lim nomi (filtr uchun). */
const FOLDER: Record<string, string> = { img: "Sayt suratlari", nsu: "Logo", art: "Grafika", tg: "Yangiliklar", files: "Hujjatlar" };

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

export async function seedMedia(db: CliDb): Promise<number> {
  const root = path.join(sourceDir(), "public");
  const rows = walk(root)
    .map((abs) => {
      const rel = path.relative(root, abs).split(path.sep).join("/");
      const t = TYPES[path.extname(abs).toLowerCase()];
      if (!t || !rel.includes("/")) return null; // favicon kabi ildiz fayllar kerak emas
      const top = rel.split("/")[0];
      return {
        path: `/${rel}`,
        kind: t.kind,
        mime: t.mime,
        bytes: statSync(abs).size,
        folder: FOLDER[top] ?? top,
        tags: [] as string[],
        alt: { uz: "", ru: "", en: "" },
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  let added = 0;
  for (let i = 0; i < rows.length; i += 200) {
    // media_path_uq qisman indeks (deleted_at is null) — ON CONFLICT unga shu shart bilan mos keladi.
    const res = await db
      .insert(media)
      .values(rows.slice(i, i + 200))
      .onConflictDoNothing({ target: media.path, where: sql`deleted_at is null` })
      .returning({ id: media.id });
    added += res.length;
  }
  return added;
}
