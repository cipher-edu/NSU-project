/**
 * Xavfsizlik hodisalari: security_incidents jadvaliga yoziladi, egasiga Telegram (IP bo'yicha 10 daqiqada 1 ta),
 * 1 soat ichida 3 ta hodisa — IP 1 soatga bloklanadi (ip_blocks jadvali).
 */
import "server-only";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { db } from "../../db/client";
import { ipBlocks, securityIncidents } from "../../db/schema/auth";
import type { Detection } from "./ids";
import { isRealIp, type RequestMeta } from "./ip";
import { PUBLIC_GLOBAL_MAX } from "./rate-limit";
import { escapeSample } from "./sanitize";
import { securityLog, sendTelegram, tashkentTime } from "./telegram";

const MIN = 60_000;
const HOUR = 60 * MIN;
const ALERT_MS = 10 * MIN;
export const BLOCK_AFTER = 3;
export const BLOCK_MS = HOUR;
const BLOCK_CACHE_MS = 30_000;
/** IP blokka hisoblanadigan hodisa turlari (ids.ts HIGH bilan bir xil). */
const BLOCKING_KINDS = ["XSS", "SQL injection", "Path traversal", "NUL bayt"];

type State = {
  alerts: Map<string, { last: number; suppressed: number }>;
  blockCache: Map<string, { until: number; checkedAt: number }>;
  globalAlertAt: number;
};
const g = globalThis as unknown as { __navduAdminSec?: State };
const S: State = (g.__navduAdminSec ??= { alerts: new Map(), blockCache: new Map(), globalAlertAt: 0 });

/** IP bloklanganmi (ip_blocks, 30 s kesh). Haqiqiy IP bo'lmagan kalitlar ("anon:...") bloklanmaydi. */
export async function isBlocked(ip: string, now = Date.now()): Promise<boolean> {
  if (!isRealIp(ip)) return false;
  const c = S.blockCache.get(ip);
  if (c && now - c.checkedAt < BLOCK_CACHE_MS) return c.until > now;
  const [row] = await db.select({ until: ipBlocks.until }).from(ipBlocks).where(eq(ipBlocks.ip, ip)).limit(1);
  const until = row?.until.getTime() ?? 0;
  S.blockCache.set(ip, { until, checkedAt: now });
  if (S.blockCache.size > 10_000) S.blockCache.clear();
  return until > now;
}

/** IP ni bloklash (avtomatik yoki admin tomonidan). Mavjud blok uzaytiriladi. */
export async function blockIp(ip: string, untilMs: number, reason: string, createdBy: string | null = null): Promise<void> {
  const until = new Date(untilMs);
  await db
    .insert(ipBlocks)
    .values({ ip, until, reason: escapeSample(reason, 200), createdBy })
    .onConflictDoUpdate({ target: ipBlocks.ip, set: { until, reason: escapeSample(reason, 200), createdBy, updatedAt: new Date() } });
  S.blockCache.set(ip, { until: untilMs, checkedAt: Date.now() });
}

export async function unblockIp(ip: string): Promise<void> {
  await db.delete(ipBlocks).where(eq(ipBlocks.ip, ip));
  S.blockCache.delete(ip);
}

/**
 * Hodisani yozadi va egasiga (throttle bilan) xabar beradi.
 * countTowardBlock=true bo'lsa 1 soat ichida BLOCK_AFTER ta hodisadan keyin IP 1 soatga bloklanadi.
 */
export async function recordIncident(d: Detection, meta: RequestMeta, countTowardBlock = true): Promise<{ blocked: boolean }> {
  const now = Date.now();
  const sample = escapeSample(d.sample);
  let blocked = false;
  try {
    // Faqat aniq hujumlar (severity "high") va haqiqiy IP blokka hisoblanadi (S2-04).
    if (countTowardBlock && d.severity !== "low" && isRealIp(meta.ip)) {
      const [{ n }] = await db
        .select({ n: count() })
        .from(securityIncidents)
        .where(
          and(
            eq(securityIncidents.ip, meta.ip),
            gt(securityIncidents.at, new Date(now - BLOCK_MS)),
            inArray(securityIncidents.kind, BLOCKING_KINDS),
          ),
        );
      if (n + 1 >= BLOCK_AFTER) {
        await blockIp(meta.ip, now + BLOCK_MS, `IDS: ${d.kind}`);
        blocked = true;
      }
    }
    await db.insert(securityIncidents).values({
      at: new Date(now),
      ip: meta.ip,
      kind: d.kind,
      field: escapeSample(d.field, 60),
      sample,
      userAgent: meta.userAgent,
      origin: meta.origin,
      path: meta.path,
      blocked,
    });
  } catch (e) {
    securityLog({ kind: "incident-persist-failed", error: e instanceof Error ? e.message : String(e) });
  }
  securityLog({ time: new Date(now).toISOString(), ip: meta.ip, kind: d.kind, field: d.field, sample, path: meta.path, blocked });

  const a = S.alerts.get(meta.ip);
  if (a && now - a.last < ALERT_MS) {
    a.suppressed++;
    return { blocked };
  }
  const extra = a?.suppressed ? ` (+${a.suppressed} ta oldingi)` : "";
  S.alerts.set(meta.ip, { last: now, suppressed: 0 });
  if (S.alerts.size > 5_000) for (const [k, v] of S.alerts) if (now - v.last >= ALERT_MS) S.alerts.delete(k);

  await sendTelegram(
    [
      `⚠️ Hujum aniqlandi — NavDU${extra}`,
      `Turi: ${d.kind}`,
      `IP: ${meta.ip}`,
      `Maydon: ${escapeSample(d.field, 60)}`,
      `Namuna: ${sample || "—"}`,
      `Yo'l: ${meta.path || "—"}`,
      `Vaqt: ${tashkentTime(now)}`,
      `Brauzer: ${meta.userAgent || "—"}`,
    ].join("\n") + (blocked ? "\nHolat: IP 1 soatga bloklandi" : ""),
  );
  return { blocked };
}

/** Umumiy soatlik limit oshganda — soatiga bir marta xabar. */
export async function alertGlobalLimit(meta: RequestMeta, bucket = "default"): Promise<void> {
  const now = Date.now();
  if (now - S.globalAlertAt < HOUR) return;
  S.globalAlertAt = now;
  securityLog({ time: new Date(now).toISOString(), kind: "global-rate-limit", bucket, ip: meta.ip });
  await sendTelegram(
    `⚠️ So'rovlar limiti oshdi (${bucket}) — NavDU\nSoatiga ${PUBLIC_GLOBAL_MAX} tadan ko'p so'rov keldi; qo'shimchalari rad etilmoqda.\nOxirgi IP: ${meta.ip}\nVaqt: ${tashkentTime(now)}`,
  );
}

/** Akkaunt bloklanganda egasiga xabar (login nomi namunasi bilan). */
export async function alertAccountLocked(login: string, ip: string): Promise<void> {
  const now = Date.now();
  const key = `lock:${login}`;
  const a = S.alerts.get(key);
  if (a && now - a.last < ALERT_MS) return;
  S.alerts.set(key, { last: now, suppressed: 0 });
  await sendTelegram(
    `🔒 Admin akkaunt vaqtincha bloklandi — NavDU\nLogin: ${escapeSample(login, 60)}\nIP: ${ip}\nVaqt: ${tashkentTime(now)}`,
  );
}

/** Testlar uchun. */
export function resetIncidentState(): void {
  S.alerts.clear();
  S.blockCache.clear();
  S.globalAlertAt = 0;
}
