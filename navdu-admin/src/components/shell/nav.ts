import type { IconName } from "@/components/ui/icons";
import { canSeeNav } from "@/server/rbac";

type NavUser = Parameters<typeof canSeeNav>[0];

/**
 * Admin navigation — single source of truth (D1).
 * Pure data (serializable) so it can be filtered on the server by RBAC and passed to the client shell.
 * `perm`: permission required to see the item (B2 RBAC string). Items without perm are always visible.
 * Labels are uz; for ru/en add `labels` map later (keys = item ids).
 */
export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  perm?: string;
  /** Optional numeric badge (e.g. new orders) — filled at runtime by the layout */
  badge?: number;
};

export type NavGroup = {
  id: string;
  label: string;
  icon: IconName;
  items: NavItem[];
};

export const NAV: NavGroup[] = [
  {
    id: "home",
    label: "Boshqaruv paneli",
    icon: "dashboard",
    items: [{ id: "dashboard", label: "Boshqaruv paneli", href: "/", icon: "dashboard", perm: "dashboard.read" }],
  },
  {
    id: "structure",
    label: "Sayt tuzilishi",
    icon: "navigation",
    items: [
      { id: "navigation", label: "Menyu", href: "/navigation", icon: "navigation", perm: "navigation.read" },
      { id: "home-page", label: "Bosh sahifa", href: "/home", icon: "globe", perm: "home.read" },
      { id: "footer", label: "Footer va aloqa", href: "/footer", icon: "phone", perm: "home.read" },
    ],
  },
  {
    id: "content",
    label: "Kontent",
    icon: "fileText",
    items: [
      { id: "pages", label: "Sahifalar", href: "/pages", icon: "file", perm: "pages.read" },
      { id: "faculties", label: "Fakultetlar", href: "/pages?prefix=/faculties", icon: "building", perm: "pages.read" },
      { id: "news", label: "Yangiliklar", href: "/news", icon: "fileText", perm: "news.read" },
      { id: "programs", label: "Ta'lim dasturlari", href: "/programs", icon: "calendar", perm: "programs.read" },
      { id: "media", label: "Media", href: "/media", icon: "images", perm: "media.read" },
    ],
  },
  {
    id: "requests",
    label: "Murojaatlar",
    icon: "inbox",
    items: [{ id: "leads", label: "Arizalar", href: "/leads", icon: "inbox", perm: "leads.read" }],
  },
  {
    id: "system",
    label: "Tizim",
    icon: "settings",
    items: [
      { id: "ui-strings", label: "Interfeys matnlari", href: "/ui-strings", icon: "globe", perm: "ui.read" },
      { id: "users", label: "Foydalanuvchilar", href: "/users", icon: "users", perm: "users.read" },
      { id: "settings", label: "Sozlamalar", href: "/settings", icon: "settings", perm: "settings.read" },
      { id: "audit", label: "Audit", href: "/audit", icon: "history", perm: "audit.read" },
      { id: "security", label: "Xavfsizlik", href: "/security", icon: "shield", perm: "security.read" },
      // Savat: hamma rol ko'radi; ro'yxat xizmatda ruxsat bo'yicha cheklanadi.
      { id: "trash", label: "Savat", href: "/trash", icon: "trash", perm: "dashboard.read" },
    ],
  },
];

/** Badge qo'yish (masalan yangi arizalar soni) — serverda layout'da. */
export function withBadges(groups: NavGroup[], badges: Record<string, number | undefined>): NavGroup[] {
  return groups.map((g) => ({ ...g, items: g.items.map((i) => (badges[i.id] ? { ...i, badge: badges[i.id] } : i)) }));
}

/** Remove items the user can't access; drop empty groups. Run on the server. */
export function filterNav(groups: NavGroup[], can: (perm: string) => boolean): NavGroup[] {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) }))
    .filter((g) => g.items.length > 0);
}

/** Foydalanuvchi uchun menyu: B2 `canSeeNav` (rol ruxsati). Serverda. */
export function navForUser(user: NavUser, groups: NavGroup[] = NAV): NavGroup[] {
  return filterNav(groups, (perm) => canSeeNav(user, perm));
}

/** Find active group/item for a pathname (+ optional query string). Longest href match wins; query-specific items win when their query matches. */
export function findActive(groups: NavGroup[], pathname: string, search = ""): { group: NavGroup; item: NavItem } | null {
  const qs = new URLSearchParams(search);
  let best: { group: NavGroup; item: NavItem; score: number } | null = null;
  for (const group of groups)
    for (const item of group.items) {
      const [path, query] = item.href.split("?");
      if (query) {
        const want = new URLSearchParams(query);
        if (![...want.entries()].every(([k, v]) => (qs.get(k) ?? "") === v)) continue;
      }
      const hit = path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
      const score = path.length + (query ? 1000 : 0);
      if (hit && (!best || score > best.score)) best = { group, item, score };
    }
  return best ? { group: best.group, item: best.item } : null;
}

/** Inline script: apply saved theme before first paint (avoids flash). */
export const THEME_STORAGE_KEY = "navdu-theme";
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})();`;
