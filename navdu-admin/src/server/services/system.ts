/**
 * Tizim: foydalanuvchilar (users.*), audit jurnali (audit.read), xavfsizlik hodisalari / IP bloklar / login limitlari (security.*).
 * Parol xeshlari hech qachon qaytarilmaydi.
 */
import { isIP } from "node:net";
import { and, asc, desc, eq, gt, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { auditLog, ipBlocks, ROLES, securityIncidents, USER_STATUSES, users } from "../../db/schema";
import { setUserPassword } from "../auth/account";
import { clearLoginRateLimits, listLoginRateLimits } from "../auth/login";
import { checkPasswordPolicy, generatePassword, hashPassword } from "../auth/password";
import { revokeAllUserSessions } from "../auth/session";
import { ConflictError, NotFoundError, ValidationError } from "../http/errors";
import { escapeLike, type ListQuery } from "../http/query";
import { parseInput, UUID_RE } from "../http/validation";
import { blockIp, unblockIp } from "../security/incidents";
import { normalizeIp } from "../security/ip";
import { defaultDeps } from "./deps";
import { zPhone, zText } from "./schemas";
import type { Actor, Db, ServiceDeps } from "./types";

const deps: ServiceDeps = defaultDeps;

function orderOf(q: ListQuery, sortable: Record<string, PgColumn>, fallback: SQL) {
  const o = q.sort.map((s) => {
    const c = sortable[s.field];
    if (!c) throw new ValidationError("So'rov parametri noto'g'ri", { sort: s.field });
    return s.dir === "desc" ? desc(c) : asc(c);
  });
  return o.length ? o : [fallback];
}

function filterConds(q: ListQuery, filterable: Record<string, PgColumn>): SQL[] {
  const out: SQL[] = [];
  for (const [k, v] of Object.entries(q.filter)) {
    const c = filterable[k];
    if (!c) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${k}`]: "Bu maydon bo'yicha filtr yo'q" });
    const vals = v.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 50);
    if (vals.length === 1 && vals[0] === "null") {
      out.push(sql`${c} is null`);
      continue;
    }
    if (c.columnType === "PgUUID" && vals.some((x) => !UUID_RE.test(x))) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${k}`]: "Identifikator noto'g'ri" });
    if (c.dataType === "boolean") {
      if (vals.length !== 1 || !["true", "false"].includes(vals[0])) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${k}`]: "true yoki false" });
      out.push(eq(c, vals[0] === "true"));
    } else if (vals.length) out.push(vals.length === 1 ? eq(c, vals[0]) : inArray(c, vals));
  }
  return out;
}

async function page<T>(rowsQ: PromiseLike<T[]>, countQ: PromiseLike<{ n: number }[]>, q: ListQuery) {
  const [data, c] = await Promise.all([rowsQ, countQ]);
  return { data, meta: { page: q.page, size: q.size, total: Number(c[0]?.n ?? 0) } };
}

/* ───────────── users ───────────── */

const userCols = {
  id: users.id,
  name: users.name,
  login: users.login,
  email: users.email,
  phone: users.phone,
  role: users.role,
  status: users.status,
  lastLoginAt: users.lastLoginAt,
  lastLoginIp: users.lastLoginIp,
  lockedUntil: users.lockedUntil,
  mustChangePassword: users.mustChangePassword,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};
export type UserDTO = { [K in keyof typeof userCols]: (typeof users.$inferSelect)[K] };

export const USERS_SORTABLE = { name: users.name, login: users.login, createdAt: users.createdAt, lastLoginAt: users.lastLoginAt, role: users.role };
export const USERS_FILTERABLE = { role: users.role, status: users.status };

export const usersService = {
  sortable: Object.keys(USERS_SORTABLE),
  filterable: Object.keys(USERS_FILTERABLE),
  defaultSort: "name",
  hasSoftDelete: false,
  /** List (filter: role, status; q: name/login/email/phone). Permission: users.read. */
  async list(actor: Actor, q: ListQuery) {
    deps.authorize(actor, "users.read");
    const db = deps.db();
    const conds = filterConds(q, USERS_FILTERABLE);
    if (q.q) {
      const p = `%${escapeLike(q.q)}%`;
      const digits = q.q.replace(/\D/g, "");
      conds.push(or(ilike(users.name, p), ilike(users.login, p), ilike(users.email, p), ...(digits.length >= 3 ? [sql`regexp_replace(coalesce(${users.phone}, ''), '\\D', '', 'g') like ${`%${digits}%`}`] : []))!);
    }
    const where = conds.length ? and(...conds) : undefined;
    return page(
      db.select(userCols).from(users).where(where).orderBy(...orderOf(q, USERS_SORTABLE, asc(users.name)), asc(users.id)).limit(q.size).offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(users).where(where),
      q,
    );
  },
  /** One user. Permission: users.read. */
  async get(actor: Actor, id: string): Promise<UserDTO> {
    deps.authorize(actor, "users.read");
    if (!UUID_RE.test(id)) throw new NotFoundError();
    const [u] = await deps.db().select(userCols).from(users).where(eq(users.id, id)).limit(1);
    if (!u) throw new NotFoundError();
    return u;
  },
};

const zLogin = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,40}$/, "Login: 3–40 ta kichik lotin harf, raqam, '.', '_', '-'");
const zRole = z.enum(ROLES, { error: "Rol noto'g'ri" });
const zEmailNorm = z.string().trim().toLowerCase().pipe(z.email("Email noto'g'ri").max(200));
const zUserCreate = z.object({
  name: z.string().trim().min(2, "Ism kamida 2 ta belgi").max(100),
  login: zLogin,
  email: zEmailNorm.nullable().optional(),
  phone: zPhone.nullable().optional(),
  role: zRole,
  /** omit → generated (returned once as `password`) */
  password: z.string().min(1, "Parol majburiy").max(256).optional(),
  /** default true: the user sets their own password on first login */
  mustChangePassword: z.boolean().optional(),
});
const zUserUpdate = z.object({
  name: z.string().trim().min(2, "Ism kamida 2 ta belgi").max(100).optional(),
  email: zEmailNorm.nullable().optional(),
  phone: zPhone.nullable().optional(),
  role: zRole.optional(),
  status: z.enum(USER_STATUSES, { error: "Holat noto'g'ri" }).optional(),
  /** optimistic lock on updatedAt (users have no version column): ISO string from get/list */
  updatedAt: z.iso.datetime({ offset: true }).optional(),
});

async function activeOwners(db: Db, exceptId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(and(eq(users.role, "owner"), eq(users.status, "active"), ne(users.id, exceptId)));
  return Number(r?.n ?? 0);
}

export const usersWriteService = {
  /**
   * Create: `{ name, login, email?, phone?, role, password?, mustChangePassword? }`. Without `password` one is generated
   * and returned once (`{ ...user, password }`). Permission: users.create.
   */
  async create(actor: Actor, raw: unknown): Promise<UserDTO & { password?: string }> {
    deps.authorize(actor, "users.create");
    const input = parseInput(zUserCreate, raw);
    const generated = input.password ? undefined : generatePassword(16);
    const password = input.password ?? generated!;
    const pol = checkPasswordPolicy(password, { login: input.login, name: input.name });
    if (!pol.ok) throw new ValidationError("Parol talablarga mos emas", { password: pol.error });
    const passwordHash = await hashPassword(password);
    const id = await deps.db().transaction(async (tx) => {
      const [dup] = await tx.select({ id: users.id }).from(users).where(or(eq(users.login, input.login), input.email ? eq(users.email, input.email) : sql`false`)).limit(1);
      if (dup) throw new ValidationError("Bunday login yoki email band", { login: "Band" });
      const [u] = await tx
        .insert(users)
        .values({ name: input.name, login: input.login, email: input.email ?? null, phone: input.phone ?? null, role: input.role, status: "active", passwordHash, mustChangePassword: input.mustChangePassword ?? true })
        .returning({ id: users.id });
      await deps.audit({ actor: actor.userId, action: "users.create", entity: "users", entityId: u.id, after: { login: input.login, role: input.role }, ip: actor.ip ?? null }, tx as Db);
      return u.id;
    });
    const u = await usersService.get(actor, id);
    return generated ? { ...u, password: generated } : u;
  },

  /** Update `{ name?, email?, phone?, role?, status?, updatedAt? }`. Disabling / role change revokes sessions. Permission: users.update. */
  async update(actor: Actor, id: string, raw: unknown): Promise<UserDTO> {
    deps.authorize(actor, "users.update");
    if (!UUID_RE.test(id)) throw new NotFoundError();
    const input = parseInput(zUserUpdate, raw);
    const self = id === actor.userId;
    if (self && input.role !== undefined && input.role !== actor.role) throw new ValidationError("O'z rolingizni o'zgartira olmaysiz", { role: "Boshqa egasi o'zgartirsin" });
    if (self && input.status === "disabled") throw new ValidationError("O'zingizni o'chira olmaysiz", { status: "Ruxsat yo'q" });
    let revoke = false;
    await deps.db().transaction(async (tx) => {
      const [ex] = await tx.select().from(users).where(eq(users.id, id)).limit(1);
      if (!ex) throw new NotFoundError();
      if (input.updatedAt && new Date(input.updatedAt).getTime() !== ex.updatedAt.getTime()) throw new ConflictError(undefined, { currentUpdatedAt: ex.updatedAt.toISOString() });
      const role = input.role ?? ex.role;
      const status = input.status ?? ex.status;
      if (ex.role === "owner" && ex.status === "active" && (role !== "owner" || status !== "active")) {
        // Serialize concurrent owner demotions/disables to guarantee >= 1 active owner.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('users:owners'))`);
        if ((await activeOwners(tx as Db, id)) === 0) {
          throw new ValidationError("Kamida bitta faol egasi qolishi kerak", { role: "Oxirgi egasi" });
        }
      }
      if (input.email) {
        const [dup] = await tx.select({ id: users.id }).from(users).where(and(sql`lower(${users.email}) = ${input.email}`, ne(users.id, id))).limit(1);
        if (dup) throw new ValidationError("Bu email band", { email: "Band" });
      }
      const patch = { name: input.name, email: input.email, phone: input.phone, role: input.role, status: input.status };
      const set = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      const where = input.updatedAt ? and(eq(users.id, id), eq(users.updatedAt, ex.updatedAt)) : eq(users.id, id);
      const [updated] = await tx.update(users).set({ ...set, updatedAt: new Date() }).where(where).returning({
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        status: users.status,
      });
      if (!updated) throw new ConflictError(undefined, { currentUpdatedAt: ex.updatedAt.toISOString() });
      revoke = role !== ex.role || (status === "disabled" && ex.status !== "disabled");
      await deps.audit(
        { actor: actor.userId, action: "users.update", entity: "users", entityId: id, before: { name: ex.name, email: ex.email, phone: ex.phone, role: ex.role, status: ex.status }, after: updated, ip: actor.ip ?? null },
        tx as Db,
      );
    });
    if (revoke && !self) await revokeAllUserSessions(id);
    return usersService.get(actor, id);
  },

  disable: (actor: Actor, id: string) => usersWriteService.update(actor, id, { status: "disabled" }),
  enable: (actor: Actor, id: string) => usersWriteService.update(actor, id, { status: "active" }),

  /**
   * Reset password: `{ password? }` (omit → generated, returned once). Sets mustChangePassword, revokes sessions.
   * Returns `{ password?: string }`. Permission: users.update.
   */
  async resetPassword(actor: Actor, id: string, raw: unknown = {}): Promise<{ password?: string }> {
    deps.authorize(actor, "users.update");
    if (!UUID_RE.test(id)) throw new NotFoundError();
    const input = parseInput(z.object({ password: z.string().min(1).max(256).optional() }), raw ?? {});
    const generated = input.password ? undefined : generatePassword(16);
    const r = await setUserPassword(id, input.password ?? generated!, { actor: actor.userId ? { id: actor.userId, login: actor.login } : null, mustChangePassword: true, ip: actor.ip });
    if (!r.ok) throw r.error === "Foydalanuvchi topilmadi" ? new NotFoundError() : new ValidationError("Parol talablarga mos emas", { password: r.error });
    return generated ? { password: generated } : {};
  },
};

/* ───────────── audit log ───────────── */

export const AUDIT_SORTABLE = { at: auditLog.at, action: auditLog.action, entity: auditLog.entity };
export const AUDIT_FILTERABLE = { entity: auditLog.entity, entityId: auditLog.entityId, actorId: auditLog.actorId, action: auditLog.action };

export const auditLogService = {
  sortable: Object.keys(AUDIT_SORTABLE),
  filterable: Object.keys(AUDIT_FILTERABLE),
  defaultSort: "-at",
  /** List (filter: entity, entityId, actorId, action; q: action/entity/actor/ip). Rows include `actorName`. Permission: audit.read. */
  async list(actor: Actor, q: ListQuery) {
    deps.authorize(actor, "audit.read");
    const db = deps.db();
    const conds = filterConds(q, AUDIT_FILTERABLE);
    if (q.q) {
      const p = `%${escapeLike(q.q)}%`;
      conds.push(or(ilike(auditLog.action, p), ilike(auditLog.entity, p), ilike(auditLog.actorLabel, p), ilike(auditLog.ip, p), ilike(auditLog.entityId, p))!);
    }
    const where = conds.length ? and(...conds) : undefined;
    return page(
      db
        .select({ id: auditLog.id, actorId: auditLog.actorId, actorLabel: auditLog.actorLabel, actorName: users.name, actorLogin: users.login, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, before: auditLog.before, after: auditLog.after, ip: auditLog.ip, at: auditLog.at })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(where)
        .orderBy(...orderOf(q, AUDIT_SORTABLE, desc(auditLog.at)), asc(auditLog.id))
        .limit(q.size)
        .offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(auditLog).where(where),
      q,
    );
  },
};

/* ───────────── security incidents ───────────── */

export const INCIDENTS_SORTABLE = { at: securityIncidents.at, ip: securityIncidents.ip, kind: securityIncidents.kind };
export const INCIDENTS_FILTERABLE = { ip: securityIncidents.ip, kind: securityIncidents.kind, blocked: securityIncidents.blocked };

export const securityIncidentsService = {
  sortable: Object.keys(INCIDENTS_SORTABLE),
  filterable: Object.keys(INCIDENTS_FILTERABLE),
  defaultSort: "-at",
  /** List (filter: ip, kind, blocked). Permission: security.read. */
  async list(actor: Actor, q: ListQuery) {
    deps.authorize(actor, "security.read");
    const db = deps.db();
    const conds = filterConds(q, INCIDENTS_FILTERABLE);
    if (q.q) {
      const p = `%${escapeLike(q.q)}%`;
      conds.push(or(ilike(securityIncidents.ip, p), ilike(securityIncidents.kind, p), ilike(securityIncidents.path, p))!);
    }
    const where = conds.length ? and(...conds) : undefined;
    return page(
      db.select().from(securityIncidents).where(where).orderBy(...orderOf(q, INCIDENTS_SORTABLE, desc(securityIncidents.at)), asc(securityIncidents.id)).limit(q.size).offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(securityIncidents).where(where),
      q,
    );
  },
};

/* ───────────── IP blocks ───────────── */

const zIp = z
  .string()
  .trim()
  .max(50)
  .superRefine((v, ctx) => {
    const cidr = /^(.+)\/(\d{1,3})$/.exec(v);
    if (cidr) {
      const fam = isIP(cidr[1]);
      const bits = Number(cidr[2]);
      const valid = fam !== 0 && bits <= (fam === 4 ? 32 : 128);
      ctx.addIssue({ code: "custom", message: valid ? "Tarmoq (CIDR) bo'yicha bloklash hali yoqilmagan — bitta IP kiriting" : "CIDR noto'g'ri" });
      return;
    }
    if (isIP(v) === 0) ctx.addIssue({ code: "custom", message: "IP manzil noto'g'ri (IPv4 yoki IPv6)" });
  })
  .transform((v) => normalizeIp(v) ?? v);
export const zIpBlockInput = z.object({
  ip: zIp,
  /** minutes from now (1 min … 1 year) */
  minutes: z.number().int().min(1).max(525_600),
  reason: zText(200).min(1, "Sabab majburiy"),
});

export const IPBLOCK_SORTABLE = { until: ipBlocks.until, ip: ipBlocks.ip, createdAt: ipBlocks.createdAt };

export const ipBlocksService = {
  sortable: Object.keys(IPBLOCK_SORTABLE),
  filterable: [] as string[],
  defaultSort: "-createdAt",
  /** Active blocks by default (`active: false` → all). Permission: security.read. */
  async list(actor: Actor, q: ListQuery & { active?: boolean }) {
    deps.authorize(actor, "security.read");
    const db = deps.db();
    const conds: SQL[] = [];
    if (q.active !== false) conds.push(gt(ipBlocks.until, new Date()));
    if (q.q) conds.push(ilike(ipBlocks.ip, `%${escapeLike(q.q)}%`));
    const where = conds.length ? and(...conds) : undefined;
    return page(
      db.select().from(ipBlocks).where(where).orderBy(...orderOf(q, IPBLOCK_SORTABLE, desc(ipBlocks.createdAt))).limit(q.size).offset((q.page - 1) * q.size),
      db.select({ n: sql<number>`count(*)::int` }).from(ipBlocks).where(where),
      q,
    );
  },
  async get(actor: Actor, ip: string) {
    deps.authorize(actor, "security.read");
    const [row] = await deps.db().select().from(ipBlocks).where(eq(ipBlocks.ip, parseInput(zIp, ip))).limit(1);
    if (!row) throw new NotFoundError();
    return row;
  },
  /** Create or extend a block: `{ ip, minutes, reason }`. Permission: security.update. */
  async create(actor: Actor, raw: unknown) {
    deps.authorize(actor, "security.update");
    const input = parseInput(zIpBlockInput, raw);
    const until = Date.now() + input.minutes * 60_000;
    await blockIp(input.ip, until, input.reason, actor.userId);
    await deps.audit({ actor: actor.userId, action: "ipblocks.create", entity: "ip_blocks", entityId: input.ip, after: { until: new Date(until).toISOString(), reason: input.reason }, ip: actor.ip ?? null });
    return ipBlocksService.get(actor, input.ip);
  },
  /** Unblock. Permission: security.update. */
  async remove(actor: Actor, ip: string) {
    deps.authorize(actor, "security.update");
    const ex = await ipBlocksService.get(actor, ip);
    await unblockIp(ex.ip);
    await deps.audit({ actor: actor.userId, action: "ipblocks.delete", entity: "ip_blocks", entityId: ex.ip, before: { until: ex.until, reason: ex.reason }, ip: actor.ip ?? null });
    return { ip: ex.ip };
  },
};

/* ───────────── login rate limits ───────────── */

const zClearLimits = z.object({ ip: zIp.optional(), login: z.string().trim().toLowerCase().max(120).optional() });

export const loginLimitsService = {
  /** Active login limits. Permission: security.read. */
  list(actor: Actor) {
    deps.authorize(actor, "security.read");
    return listLoginRateLimits();
  },
  /** Clears limits for an IP and/or login (both empty → all). Audited. Permission: security.update. */
  async clear(actor: Actor, raw: unknown) {
    deps.authorize(actor, "security.update");
    const input = parseInput(zClearLimits, raw ?? {});
    const cleared = clearLoginRateLimits({ ip: input.ip, login: input.login });
    await deps.audit({ actor: actor.userId, action: "security.login_limits.clear", entity: "login_limits", entityId: input.login ?? input.ip ?? "*", after: { ip: input.ip ?? null, login: input.login ?? null, cleared }, ip: actor.ip ?? null });
    return { cleared };
  },
};
