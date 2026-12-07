/**
 * Sozlamalar (settings: key unique, value jsonb, version). Kalitlar va zod sxemalari — shartnoma 2-bo'lim.
 * Ruxsat har kalit bo'yicha (`rbac.settingPermission`): home.* va site.contact → home.read/update, header.* → navigation.*,
 * qolganlari → settings.read/update.
 * `telegram.notify.botToken` bazada secret-box bilan shifrlanadi; o'qishda maskalanadi (`********1234`).
 * Maskalangan qiymat qaytarib yuborilsa — eski token saqlanadi; "" — token o'chiriladi.
 */
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { HOME_SECTIONS, SETTING_KEYS, settings, type SettingKey, type SettingValues, type TelegramNotify } from "../../db/schema";
import { ConflictError, NotFoundError, RateLimitError, ValidationError } from "../http/errors";
import { settingPermission } from "../rbac";
import { createRateLimiter } from "../security/rate-limit";
import { open as openSecret, seal, secretKeyConfigured } from "../security/secret-box";
import { cleanLine } from "../security/sanitize";
import { sendTelegramVia, tashkentTime } from "../security/telegram";
import { can, defaultDeps } from "./deps";
import { i18nAny, zHref, zHttpsUrl, zPath, zText } from "./schemas";
import type { Actor, Db } from "./types";

const deps = defaultDeps;

const zEmail = z.string().trim().max(200).regex(/^$|^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/, "Email noto'g'ri");
const zNum = z.number().finite().min(0).max(1_000_000_000);

export const SETTING_SCHEMAS = {
  "site.contact": z.object({
    phone: zText(60),
    tel: z.string().trim().max(30).regex(/^$|^\+?[0-9]{5,20}$/, "Faqat raqamlar (masalan +998792237789)"),
    email: zEmail,
    admission: zEmail,
    apply: zHref,
    socials: z.array(z.object({ label: zText(60), href: zHref })).max(20),
    newsChannels: z
      .array(
        z.object({
          label: zText(100),
          handle: z.string().trim().max(64).regex(/^$|^[A-Za-z0-9_]{2,64}$/, "Kanal nomi: lotin harflari, raqam va '_' (@ siz)"),
          url: zHttpsUrl,
        }),
      )
      .max(10),
  }),
  "site.seo": z.object({
    siteUrl: z
      .string()
      .trim()
      .max(200)
      .refine((v) => {
        if (!v || /[\s"'<>`\\]/.test(v)) return false;
        try {
          const u = new URL(v);
          return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname && !u.username && !u.password && (u.pathname === "/" || u.pathname === "") && !u.search && !u.hash;
        } catch {
          return false;
        }
      }, "Masalan: https://nsuni.uz (oxirida '/' siz)")
      .transform((v) => v.replace(/\/+$/, "")),
    defaultOgImage: zPath.nullable(),
  }),
  "header.photos": z.array(zPath).max(30),
  "home.sections": z.object({
    hidden: z.array(z.enum(HOME_SECTIONS)).max(HOME_SECTIONS.length),
    university: z.array(z.object({ value: zNum, unit: zText(20), label: i18nAny(200) })).max(20),
    campus: z.array(z.object({ value: zNum, unit: i18nAny(40), label: i18nAny(200) })).max(20),
    useful: z.array(z.object({ href: zHref, img: zPath })).max(30),
    gallery: z.array(z.object({ img: zPath, title: i18nAny(200), note: i18nAny(300) })).max(60),
    facultyImages: z.record(z.string().trim().max(200), zPath),
    vistaImage: zPath,
    finalImage: zPath,
    newsCount: z.number().int().min(0).max(60),
  }),
  "telegram.notify": z.object({
    enabled: z.boolean(),
    botToken: z.string().trim().max(200),
    chatId: z.string().trim().max(100).regex(/^$|^(-?\d{1,20}|@[A-Za-z0-9_]{4,64})$/, "Chat ID: raqam (masalan -1001234567890) yoki @kanal"),
  }),
} satisfies { [K in SettingKey]: z.ZodType };

/** Defaults returned when a key is not stored yet (version 0). */
export const SETTING_DEFAULTS: SettingValues = {
  "site.contact": { phone: "", tel: "", email: "", admission: "", apply: "/#ariza", socials: [], newsChannels: [] },
  "site.seo": { siteUrl: "https://nsuni.uz", defaultOgImage: null },
  "header.photos": [],
  "home.sections": { hidden: [], university: [], campus: [], useful: [], gallery: [], facultyImages: {}, vistaImage: "", finalImage: "", newsCount: 6 },
  "telegram.notify": { enabled: false, botToken: "", chatId: "" },
};

export const isSettingKey = (k: string): k is SettingKey => (SETTING_KEYS as readonly string[]).includes(k);

const MASK = "********";
const TOKEN_RE = /^\d{3,20}:[A-Za-z0-9_-]{20,80}$/;

/** Stored → API: botToken masked. */
function present(key: SettingKey, value: unknown): unknown {
  if (key !== "telegram.notify") return value;
  const v = value as TelegramNotify;
  const plain = openSecret(v.botToken);
  return { ...v, botToken: v.botToken ? `${MASK}${(plain ?? "").slice(-4)}` : "" };
}

export type SettingDTO<K extends SettingKey = SettingKey> = { key: K; value: SettingValues[K]; version: number; updatedAt: Date | null };

async function readRow(db: Db, key: string) {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return row ?? null;
}

const g = globalThis as unknown as { __navduTgTest?: ReturnType<typeof createRateLimiter> };
const tgLimiter = (g.__navduTgTest ??= createRateLimiter({ windowMs: 60_000, max: 3 }));

export const settingsService = {
  schemas: SETTING_SCHEMAS,
  keys: SETTING_KEYS,

  /** All known keys the actor may read: `{ key, value, version (0 = not stored, defaults), updatedAt }[]`. */
  async list(actor: Actor): Promise<SettingDTO[]> {
    const rows = await deps.db().select().from(settings);
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return SETTING_KEYS.filter((k) => actor.system || can(actor, settingPermission(k, "read"))).map((k) => {
      const r = byKey.get(k);
      return { key: k, value: present(k, r ? r.value : SETTING_DEFAULTS[k]) as never, version: r?.version ?? 0, updatedAt: r?.updatedAt ?? null };
    });
  },

  /** One key (defaults with version 0 when not stored). 404 for unknown keys. Permission: per key (read). */
  async get<K extends SettingKey>(actor: Actor, key: K | string): Promise<SettingDTO<K>> {
    if (!isSettingKey(key)) throw new NotFoundError("Noma'lum sozlama");
    deps.authorize(actor, settingPermission(key, "read"));
    const r = await readRow(deps.db(), key);
    return { key: key as K, value: present(key, r ? r.value : SETTING_DEFAULTS[key]) as SettingValues[K], version: r?.version ?? 0, updatedAt: r?.updatedAt ?? null };
  },

  /**
   * Upsert with optimistic lock: `{ value, version }` — `version` = value from get (0 when not stored yet). 409 on mismatch.
   * Value validated by the key's zod schema. Permission: per key (update). Audit + revalidateSite().
   */
  async set(actor: Actor, key: string, raw: { value: unknown; version?: number | null }): Promise<SettingDTO> {
    if (!isSettingKey(key)) throw new NotFoundError("Noma'lum sozlama");
    deps.authorize(actor, settingPermission(key, "update"));
    const r = SETTING_SCHEMAS[key].safeParse(raw.value);
    if (!r.success) {
      const fields: Record<string, string> = {};
      for (const i of r.error.issues) fields[["value", ...i.path.map(String)].join(".")] ??= i.message;
      throw new ValidationError("Sozlama qiymati noto'g'ri", fields);
    }
    const expected = raw.version ?? 0;
    const saved = await deps.db().transaction(async (txx) => {
      const tx = txx as Db;
      const ex = await readRow(tx, key);
      let value: unknown = r.data;
      if (key === "telegram.notify") {
        const v = r.data as TelegramNotify;
        const prev = (ex?.value as TelegramNotify | undefined)?.botToken ?? "";
        let botToken = "";
        if (v.botToken.startsWith(MASK)) botToken = prev;
        else if (v.botToken) {
          if (!TOKEN_RE.test(v.botToken)) throw new ValidationError("Bot token noto'g'ri", { "value.botToken": "Format: 123456789:AA…" });
          botToken = seal(v.botToken);
        }
        if (v.enabled && (!botToken || !v.chatId)) throw new ValidationError("Bot token va chat ID kerak", { "value.chatId": "Yoqish uchun token va chat ID kiriting" });
        value = { ...v, botToken };
      }
      let row;
      if (!ex) {
        if (expected !== 0) throw new ConflictError("Sozlama hali yaratilmagan", { currentVersion: 0 });
        [row] = await tx.insert(settings).values({ key, value }).returning();
      } else {
        if (expected !== ex.version) throw new ConflictError(undefined, { currentVersion: ex.version });
        [row] = await tx
          .update(settings)
          .set({ value, version: sql`${settings.version} + 1`, updatedAt: new Date() })
          .where(sql`${settings.id} = ${ex.id} and ${settings.version} = ${ex.version}`)
          .returning();
        if (!row) throw new ConflictError(undefined, { currentVersion: ex.version });
      }
      await deps.audit({ actor: actor.userId, action: "settings.update", entity: "settings", entityId: key, before: ex ? { value: ex.value } : null, after: { value }, ip: actor.ip ?? null }, tx);
      return row;
    });
    if (key !== "telegram.notify") deps.revalidate?.("settings");
    return { key, value: present(key, saved.value) as never, version: saved.version, updatedAt: saved.updatedAt };
  },

  /** True when SECRET_BOX_KEY is configured (otherwise the bot token is stored base64-encoded only — UI should warn). */
  secretKeyConfigured,
};

/** Internal: decrypted Telegram config (never expose). `null` when disabled or incomplete. */
export async function telegramConfig(db: Db = deps.db()): Promise<{ token: string; chatId: string } | null> {
  const r = await readRow(db, "telegram.notify");
  const v = r?.value as TelegramNotify | undefined;
  if (!v?.enabled || !v.botToken || !v.chatId) return null;
  const token = openSecret(v.botToken);
  return token ? { token, chatId: v.chatId } : null;
}

/** Internal: typed value of a setting for public endpoints (defaults when missing). */
export async function settingValue<K extends SettingKey>(key: K, db: Db = deps.db()): Promise<SettingValues[K]> {
  const r = await readRow(db, key);
  return (r ? r.value : SETTING_DEFAULTS[key]) as SettingValues[K];
}

/**
 * Admin "Sinov xabari": sends a test message with the stored `telegram.notify` config (even if disabled).
 * Returns `{ sent, configured }`. 3 per minute per user. Permission: settings.update. Audited.
 */
export async function telegramTest(actor: Actor): Promise<{ sent: boolean; configured: boolean }> {
  deps.authorize(actor, "settings.update");
  if (tgLimiter.hit(`tg:${actor.userId ?? "system"}`)) throw new RateLimitError("Sinov xabari tez-tez yuborilmoqda — bir daqiqadan keyin urinib ko'ring", 60);
  const r = await readRow(deps.db(), "telegram.notify");
  const v = r?.value as TelegramNotify | undefined;
  const token = v?.botToken ? openSecret(v.botToken) : null;
  const configured = !!(token && v?.chatId);
  const text = ["✅ Sinov xabari — NavDU admin panel", actor.login ? `Yubordi: ${cleanLine(actor.login, 60)}` : "", `Vaqt: ${tashkentTime(Date.now())}`].filter(Boolean).join("\n");
  const sent = configured ? await sendTelegramVia(token!, v!.chatId, text) : false;
  await deps.audit({ actor: actor.userId, action: "telegram.test", entity: "settings", entityId: "telegram.notify", after: { sent, configured }, ip: actor.ip ?? null });
  return { sent, configured };
}
