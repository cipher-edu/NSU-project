/**
 * Auth va xavfsizlik jadvallari (egasi: B1).
 * users, sessions, audit_log, security_incidents, ip_blocks (tenantsiz — NavDU bitta universitet).
 */
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { inList, pk, timestamps } from "./_shared";

export const ROLES = ["owner", "admin", "editor", "operator"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["active", "disabled"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

const tz = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable(
  "users",
  {
    id: pk(),
    name: text("name").notNull(),
    /** Kichik harfda saqlanadi (normalizeLogin). */
    login: text("login").notNull().unique(),
    email: text("email").unique(),
    /** Ixtiyoriy aloqa telefoni. Login uchun ishlatilmaydi. */
    phone: text("phone"),
    /** scrypt$N$r$p$salt$hash — hech qachon API/logga chiqmaydi. */
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<Role>().notNull(),
    status: text("status").$type<UserStatus>().notNull().default("active"),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: tz("locked_until"),
    lastLoginAt: tz("last_login_at"),
    lastLoginIp: text("last_login_ip"),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    passwordChangedAt: tz("password_changed_at"),
    ...timestamps,
  },
  (t) => [
    check("users_role_chk", inList(t.role, ROLES)),
    check("users_status_chk", inList(t.status, USER_STATUSES)),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha256(token) hex. Token o'zi faqat cookie'da. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: tz("created_at").notNull().defaultNow(),
    /** Mutlaq muddat (7 kun). */
    expiresAt: tz("expires_at").notNull(),
    /** Oxirgi faollik (12 soat harakatsizlik chegarasi). */
    lastSeenAt: tz("last_seen_at").notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt), index("sessions_last_seen_idx").on(t.lastSeenAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: pk(),
    /** null — tizim yoki anonim (masalan, noma'lum login bilan urinish). */
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** Login nusxasi (foydalanuvchi o'chirilsa ham tarix qoladi). */
    actorLabel: text("actor_label"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    /** Faqat o'zgargan maydonlar (maxfiy kalitlar "[redacted]"). */
    before: jsonb("before").$type<Record<string, unknown>>(),
    after: jsonb("after").$type<Record<string, unknown>>(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    at: tz("at").notNull().defaultNow(),
  },
  (t) => [
    index("audit_at_idx").on(t.at),
    index("audit_entity_idx").on(t.entity, t.entityId),
    index("audit_entity_action_at_idx").on(t.entity, t.entityId, t.action, t.at),
    index("audit_actor_idx").on(t.actorId),
  ],
);

export const securityIncidents = pgTable(
  "security_incidents",
  {
    id: pk(),
    at: tz("at").notNull().defaultNow(),
    ip: text("ip").notNull(),
    kind: text("kind").notNull(),
    field: text("field"),
    sample: text("sample"),
    userAgent: text("user_agent"),
    origin: text("origin"),
    path: text("path"),
    /** Shu hodisadan keyin IP bloklanganmi. */
    blocked: boolean("blocked").notNull().default(false),
  },
  (t) => [index("security_incidents_at_idx").on(t.at), index("security_incidents_ip_idx").on(t.ip, t.at)],
);

export const ipBlocks = pgTable(
  "ip_blocks",
  {
    ip: text("ip").primaryKey(),
    until: tz("until").notNull(),
    reason: text("reason").notNull(),
    /** null — avtomatik (IDS); aks holda qo'lda bloklagan admin. */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("ip_blocks_until_idx").on(t.until)],
);

// Qator turlari (User, Session, AuditEntry ...) — ./types.ts
