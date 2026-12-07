/**
 * Rollar va ruxsatlar (statik xarita, shartnoma 3-bo'lim RBAC). Tenant tushunchasi yo'q.
 * Toza modul (DB/Next importi yo'q) — UI menyuni yashirish uchun ham ishlatadi (`canSeeNav`),
 * lekin haqiqiy tekshiruv FAQAT serverda (xizmatlar `deps.authorize`, sahifalar `requirePageUser`).
 */
import type { Role } from "../db/schema/auth";

export type { Role };

/** Resurslar → ruxsat etilgan amallar. Yangi resurs: shu yerga yozing va rollarga bering. */
const RESOURCES = {
  dashboard: ["read"],
  pages: ["read", "create", "update", "delete", "publish"],
  navigation: ["read", "update"],
  home: ["read", "update"],
  ui: ["read", "update"],
  news: ["read", "create", "update", "delete"],
  programs: ["read", "create", "update", "delete"],
  leads: ["read", "update", "delete"],
  media: ["read", "create", "update", "delete"],
  settings: ["read", "update"],
  users: ["read", "create", "update", "delete"],
  audit: ["read"],
  security: ["read", "update"],
} as const;

type Resources = typeof RESOURCES;
export type Resource = keyof Resources;
export type Permission = {
  [R in keyof Resources]: `${R & string}.${Resources[R][number]}`;
}[keyof Resources];

export const ALL_PERMISSIONS: readonly Permission[] = Object.entries(RESOURCES).flatMap(([r, acts]) =>
  (acts as readonly string[]).map((a) => `${r}.${a}` as Permission),
);

const all = (resource: Resource): Permission[] => ALL_PERMISSIONS.filter((p) => p.startsWith(`${resource}.`));

/** Kontent: sahifalar (nashr bilan), menyu, bosh sahifa, interfeys matnlari, yangiliklar, dasturlar, media. */
const CONTENT: Permission[] = [...all("pages"), ...all("navigation"), ...all("home"), ...all("ui"), ...all("news"), ...all("programs"), ...all("media")];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  /** Hammasi. */
  owner: new Set(ALL_PERMISSIONS),
  /** users.* va security.* dan tashqari hammasi. */
  admin: new Set<Permission>(ALL_PERMISSIONS.filter((p) => !p.startsWith("users.") && !p.startsWith("security."))),
  /** Kontent (nashr qila oladi) + dashboard. */
  editor: new Set<Permission>(["dashboard.read", ...CONTENT]),
  /** Dashboard + arizalar (o'chirishsiz). */
  operator: new Set<Permission>(["dashboard.read", "leads.read", "leads.update"]),
};

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, v);
}

export function isPermission(v: unknown): v is Permission {
  return typeof v === "string" && (ALL_PERMISSIONS as readonly string[]).includes(v);
}

export function hasPermission(role: Role | string, perm: Permission | string): boolean {
  return isRole(role) && (ROLE_PERMISSIONS[role]?.has(perm as Permission) ?? false);
}

export function permissionsOf(role: Role | string): Permission[] {
  return isRole(role) ? [...ROLE_PERMISSIONS[role]] : [];
}

/**
 * Sozlama kaliti → kerakli ruxsat: `home.*` → home.*, `header.*` → navigation.* (Menyu ekrani),
 * `site.contact` → home.* (Footer va aloqa ekrani — kontent), qolganlari → settings.*.
 */
export function settingPermission(key: string, action: "read" | "update"): Permission {
  if (key.startsWith("home.") || key === "site.contact") return `home.${action}`;
  if (key.startsWith("header.")) return action === "read" ? "navigation.read" : "navigation.update";
  return `settings.${action}`;
}

/**
 * Sidebar elementi ko'rinadimi (D1 `components/shell/nav.ts`). `perm` — "resurs" yoki "resurs.amal" (standart amal: read).
 * Faqat UX — haqiqiy tekshiruv xizmatlarda.
 */
export function canSeeNav(user: { role: string }, perm: string): boolean {
  const [resource, action = "read"] = perm.split(".");
  if (!(resource in RESOURCES)) return false;
  return hasPermission(user.role, `${resource}.${action}`);
}
