/**
 * Jarayon ichidagi (bitta instans) sirpanuvchi oyna rate-limiterlari.
 * Bir nechta instansga o'tilsa — Postgres/Redis'ga ko'chiriladi (interfeys o'zgarmaydi).
 */

const MIN = 60_000;
const HOUR = 60 * MIN;

export type RateLimiter = {
  /** Urinishni hisobga oladi. true — limit oshdi (rad eting). */
  hit(key: string, now?: number): boolean;
  /** Hisobga olmasdan tekshiradi. */
  isLimited(key: string, now?: number): boolean;
  /** Oyna tugashigacha qolgan ms (limit oshmagan bo'lsa 0). */
  retryAfterMs(key: string, now?: number): number;
  reset(key: string): void;
  clear(): void;
  /** Hozir limitda turgan kalitlar (admin /security ko'rinishi uchun). */
  limitedKeys(now?: number): { key: string; retryAfterMs: number }[];
};

export function createRateLimiter(opts: { windowMs: number; max: number; maxKeys?: number }): RateLimiter {
  const { windowMs, max } = opts;
  const maxKeys = opts.maxKeys ?? 50_000;
  const hits = new Map<string, number[]>();
  let lastPrune = 0;

  const fresh = (key: string, now: number) => (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  const prune = (now: number) => {
    if (now - lastPrune < Math.min(windowMs, MIN) && hits.size < maxKeys) return;
    lastPrune = now;
    for (const [k, arr] of hits) if (!arr.some((t) => now - t < windowMs)) hits.delete(k);
    // Xotira himoyasi: juda ko'p kalit bo'lsa eng eskilarini tashlaymiz.
    if (hits.size >= maxKeys) {
      const drop = hits.size - Math.floor(maxKeys * 0.9);
      let i = 0;
      for (const k of hits.keys()) {
        if (i++ >= drop) break;
        hits.delete(k);
      }
    }
  };

  return {
    hit(key, now = Date.now()) {
      prune(now);
      const arr = fresh(key, now);
      // S1-03: rad etilgan urinish yozilmaydi — blok oyna tugashi bilan tugaydi (cho'zilmaydi).
      if (arr.length >= max) {
        hits.set(key, arr);
        return true;
      }
      arr.push(now);
      hits.set(key, arr);
      return false;
    },
    isLimited(key, now = Date.now()) {
      return fresh(key, now).length >= max;
    },
    retryAfterMs(key, now = Date.now()) {
      const arr = fresh(key, now);
      if (arr.length < max) return 0;
      return Math.max(0, arr[arr.length - max] + windowMs - now);
    },
    reset(key) {
      hits.delete(key);
    },
    clear() {
      hits.clear();
    },
    limitedKeys(now = Date.now()) {
      const out: { key: string; retryAfterMs: number }[] = [];
      for (const k of hits.keys()) {
        const r = this.retryAfterMs(k, now);
        if (r > 0) out.push({ key: k, retryAfterMs: r });
      }
      return out;
    },
  };
}

type Limiters = {
  publicIp: RateLimiter;
  publicGlobal: Map<string, RateLimiter>;
  dedupe: Map<string, number>;
};
const g = globalThis as unknown as { __navduAdminRate2?: Limiters };
const L: Limiters = (g.__navduAdminRate2 ??= {
  publicIp: createRateLimiter({ windowMs: MIN, max: 5 }),
  publicGlobal: new Map(),
  dedupe: new Map(),
});

const GLOBAL_WINDOW = HOUR;
/** Bucket bo'yicha soatlik umumiy limit (faqat QABUL QILINGAN so'rovlar hisoblanadi). PUBLIC_GLOBAL_MAX env. */
const GLOBAL_MAX = Math.max(1, Number(process.env.PUBLIC_GLOBAL_MAX) || 300);
const DEDUPE_MS = 10 * MIN;

function globalLimiter(bucket: string): RateLimiter {
  let gl = L.publicGlobal.get(bucket);
  if (!gl) L.publicGlobal.set(bucket, (gl = createRateLimiter({ windowMs: GLOBAL_WINDOW, max: GLOBAL_MAX })));
  return gl;
}

/**
 * Ommaviy POST — validatsiyadan OLDIN chaqiriladi: IP bo'yicha 5/daqiqa (bucket ichida) va umumiy limit
 * to'lganmi (hisoblamasdan). "ip" | "global" | null. Yaroqsiz so'rovlar umumiy limitni sarflamaydi (A2-01).
 */
export function hitRateLimit(ip: string, bucket = "default", now = Date.now()): "ip" | "global" | null {
  if (L.publicIp.hit(`${bucket}:${ip}`, now)) return "ip";
  if (globalLimiter(bucket).isLimited("all", now)) return "global";
  return null;
}

/**
 * Validatsiyadan (zod/IDS) KEYIN, so'rov qabul qilinganda chaqiring — umumiy soatlik hisobga qo'shadi.
 * "global" qaytsa limit to'lgan (bu so'rov ham rad etilsin).
 */
export function countAccepted(bucket = "default", now = Date.now()): "global" | null {
  return globalLimiter(bucket).hit("all", now) ? "global" : null;
}

export const PUBLIC_GLOBAL_MAX = GLOBAL_MAX;

const DEDUPE_MAX_KEYS = 50_000;

/** Shu kalit (masalan telefon) 10 daqiqa ichida yuborilgan bo'lsa true. */
export function isDuplicate(key: string, now = Date.now()): boolean {
  for (const [k, t] of L.dedupe) if (now - t >= DEDUPE_MS) L.dedupe.delete(k);
  const prev = L.dedupe.get(key);
  if (prev !== undefined && now - prev < DEDUPE_MS) return true;
  if (L.dedupe.size >= DEDUPE_MAX_KEYS) {
    const drop = L.dedupe.size - Math.floor(DEDUPE_MAX_KEYS * 0.9);
    let i = 0;
    for (const k of L.dedupe.keys()) {
      if (i++ >= drop) break;
      L.dedupe.delete(k);
    }
  }
  L.dedupe.set(key, now);
  return false;
}

/** Testlar uchun. */
export function resetPublicRateLimits(): void {
  L.publicIp.clear();
  L.publicGlobal.clear();
  L.dedupe.clear();
}
