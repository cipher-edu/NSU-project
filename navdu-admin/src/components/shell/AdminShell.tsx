"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Breadcrumbs, Drawer, DropdownMenu, Icon, IconButton, Kbd, ToastProvider, cn } from "@/components/ui";
import { findActive, THEME_STORAGE_KEY, type NavGroup } from "./nav";
import { CommandPalette } from "./CommandPalette";
import { NotificationBell } from "@/components/admin/NotificationBell";
import { shellStrings as s } from "./shellStrings";

export type ShellUser = { name: string; email?: string; roleLabel: string; avatarUrl?: string };

export type AdminShellProps = {
  /** Already RBAC-filtered nav (filterNav on the server) */
  nav: NavGroup[];
  user: ShellUser;
  /** Logout: Server Action (B2 logoutAction) or POST URL */
  logoutAction?: string | ((formData: FormData) => void | Promise<void>);
  unreadNotifications?: number;
  children: React.ReactNode;
};

const SIDEBAR_KEY = "mk-sidebar-collapsed";

function useTheme() {
  const [theme, setThemeState] = useState<"light" | "dark">("light");
  useEffect(() => {
    setThemeState(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  }, []);
  const setTheme = (t: "light" | "dark") => {
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, t);
    } catch {}
    setThemeState(t);
  };
  return [theme, setTheme] as const;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-[var(--mk-gold-400)]/40" style={{ width: size, height: size }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- static brand logo from /public */}
      <img src="/logo.png" alt="" width={size} height={size} className="size-full object-contain p-0.5" />
    </span>
  );
}

const OPEN_KEY = "mk-nav-open";

/** Qaysi guruhlar ochiq — localStorage'da eslab qolinadi; joriy sahifa guruhi doim ochiq. */
function useOpenGroups(activeGroupId: string | undefined) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      setOpen(JSON.parse(localStorage.getItem(OPEN_KEY) || "{}"));
    } catch {}
  }, []);
  const isOpen = (id: string) => open[id] ?? id === activeGroupId;
  const toggle = (id: string) =>
    setOpen((o) => {
      const next = { ...o, [id]: !(o[id] ?? id === activeGroupId) };
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  return { isOpen, toggle };
}

/**
 * Akkordeon menyu (katta yoshdagi foydalanuvchilar uchun): nomlar doim ko'rinadi, 15px matn, 44px qator,
 * guruh sarlavhasi bosilganda ochiladi/yopiladi. Bitta bandli guruh — to'g'ridan-to'g'ri havola.
 */
function NavTree({ nav, pathname, tone = "nav" }: { nav: NavGroup[]; pathname: string; tone?: "nav" | "plain" }) {
  const search = useSearchParams()?.toString() ?? "";
  const act = findActive(nav, pathname, search);
  const { isOpen, toggle } = useOpenGroups(act?.group.id);
  const fg = tone === "nav" ? "text-nav-fg" : "text-fg";
  const muted = tone === "nav" ? "text-nav-muted" : "text-muted";
  const hover = tone === "nav" ? "hover:bg-nav-hover" : "hover:bg-hover";
  const itemCls = (on: boolean) =>
    cn(
      "relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
      on ? "bg-nav-active text-nav-active-fg" : cn(fg, hover),
    );
  return (
    <nav aria-label={s.mainNav} className="flex flex-col gap-1">
      {nav.map((g) => {
        if (g.items.length === 1) {
          const it = g.items[0];
          const on = act?.item.id === it.id;
          return (
            <Link key={g.id} href={it.href} aria-current={on ? "page" : undefined} className={cn(itemCls(on), "font-semibold")}>
              <Icon name={it.icon} size={20} className={on ? "" : muted} />
              <span className="flex-1">{it.label}</span>
              {it.badge ? <span className="mk-num rounded-full bg-accent px-2 text-xs font-semibold text-[var(--mk-emerald-950)]">{it.badge}</span> : null}
            </Link>
          );
        }
        const open = isOpen(g.id);
        const here = act?.group.id === g.id;
        const total = g.items.reduce((n, it) => n + (it.badge ?? 0), 0);
        const panelId = `mk-nav-${g.id}`;
        return (
          <div key={g.id} className="flex flex-col">
            <button
              type="button"
              onClick={() => toggle(g.id)}
              aria-expanded={open}
              aria-controls={panelId}
              className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold transition-colors", fg, hover)}
            >
              <Icon name={g.icon} size={20} className={here ? "text-gold" : muted} />
              <span className="flex-1">{g.label}</span>
              {!open && total ? <span className="mk-num rounded-full bg-accent px-2 text-xs font-semibold text-[var(--mk-emerald-950)]">{total}</span> : null}
              <Icon name="chevronDown" size={18} className={cn(muted, "transition-transform duration-200", open ? "rotate-180" : "")} />
            </button>
            <ul id={panelId} hidden={!open} className="mb-1 ml-[22px] flex flex-col gap-0.5 border-l border-nav-line pl-2">
              {g.items.map((it) => {
                const on = act?.item.id === it.id;
                return (
                  <li key={it.id}>
                    <Link href={it.href} aria-current={on ? "page" : undefined} className={itemCls(on)}>
                      <Icon name={it.icon} size={18} className={on ? "" : muted} />
                      <span className="flex-1">{it.label}</span>
                      {it.badge ? <span className="mk-num rounded-full bg-accent px-2 text-xs font-semibold text-[var(--mk-emerald-950)]">{it.badge}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** Yig'ilgan holat: faqat ikonkalar (sichqoncha bilan ustiga borilganda nomi chiqadi). */
function NavIcons({ nav, pathname }: { nav: NavGroup[]; pathname: string }) {
  const search = useSearchParams()?.toString() ?? "";
  const act = findActive(nav, pathname, search);
  return (
    <ul className="flex flex-col items-center gap-1">
      {nav.flatMap((g, gi) => [
        gi > 0 ? <li key={`sep-${g.id}`} aria-hidden className="my-1 h-px w-8 bg-nav-line" /> : null,
        ...g.items.map((it) => {
          const on = act?.item.id === it.id;
          return (
            <li key={it.id}>
              <Link
                href={it.href}
                aria-label={it.label}
                title={it.label}
                aria-current={on ? "page" : undefined}
                className={cn("relative grid size-11 place-items-center rounded-xl transition-colors", on ? "bg-nav-active text-nav-active-fg" : "text-nav-muted hover:bg-nav-hover hover:text-nav-fg")}
              >
                <Icon name={it.icon} size={20} />
                {it.badge ? <span className="absolute right-1 top-1 size-2 rounded-full bg-accent" aria-hidden /> : null}
              </Link>
            </li>
          );
        }),
      ])}
    </ul>
  );
}

export function AdminShell({ nav, user, logoutAction, unreadNotifications = 0, children }: AdminShellProps) {
  const pathname = usePathname() ?? "/";
  const search = useSearchParams()?.toString() ?? "";
  const active = findActive(nav, pathname, search);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useTheme();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1");
    } catch {}
  }, []);
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, search]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }, []);

  // Global shortcuts: ⌘K / Ctrl+K palette (outside contenteditable rich-text), "[" toggle sidebar (outside inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (tgt?.closest("[contenteditable=true], .rte")) return;
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (tgt?.closest("input,textarea,select,[contenteditable=true]")) return;
      if (e.key === "[" && !e.metaKey && !e.ctrlKey) toggleCollapsed();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);
  const canSettings = nav.some((g) => g.items.some((i) => i.href === "/settings"));

  const crumbs = active
    ? active.group.items.length > 1 || active.group.label !== active.item.label
      ? [{ label: active.group.label }, { label: active.item.label, href: active.item.href }]
      : [{ label: active.item.label }]
    : [];

  return (
    <ToastProvider>
      <a href="#mk-main" className="sr-only z-[var(--mk-z-tooltip)] rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {s.skipToContent}
      </a>
      <div className="fixed inset-0 flex overflow-hidden bg-bg text-fg">
        {/* Sidebar: akkordeon menyu (yig'ilganda — faqat ikonkalar) */}
        <aside
          className={cn("mk-nav hidden shrink-0 flex-col border-r border-nav-line bg-nav transition-[width] duration-200 lg:flex", collapsed ? "w-[72px]" : "w-[272px]")}
          aria-label={s.mainNav}
        >
          <Link href="/" aria-label={`${s.appName} — ${s.home}`} className={cn("flex h-[var(--mk-topbar-h)] shrink-0 items-center gap-3 border-b border-nav-line", collapsed ? "justify-center" : "px-4")}>
            <Logo />
            {!collapsed ? (
              <span className="leading-tight">
                <span className="block text-[15px] font-semibold text-nav-fg">{s.appName}</span>
                <span className="block text-xs text-nav-muted">{s.appSub}</span>
              </span>
            ) : null}
          </Link>
          <div className={cn("mk-scroll flex-1 overflow-y-auto py-3", collapsed ? "px-2" : "px-3")}>
            {collapsed ? <NavIcons nav={nav} pathname={pathname} /> : <NavTree nav={nav} pathname={pathname} />}
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            title={`${collapsed ? s.expand : s.collapse} ( [ )`}
            className={cn("flex min-h-11 shrink-0 items-center gap-3 border-t border-nav-line text-[15px] font-medium text-nav-muted hover:bg-nav-hover hover:text-nav-fg", collapsed ? "justify-center" : "px-6")}
          >
            <Icon name="panelLeft" size={20} />
            {!collapsed ? <span>{s.collapse}</span> : <span className="sr-only">{s.expand}</span>}
          </button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar */}
          <header className="z-[var(--mk-z-topbar)] flex h-[var(--mk-topbar-h)] shrink-0 items-center gap-2 border-b border-nav-line bg-nav px-3 lg:px-4">
            <IconButton icon="menu" label={s.openMenu} onClick={() => setMobileOpen(true)} className="lg:hidden" />
            <span className="lg:hidden">
              <Logo size={30} />
            </span>
            <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
              {active ? (
                <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary-soft-fg">
                  <Icon name={active.item.icon} size={16} />
                </span>
              ) : null}
              <Breadcrumbs items={crumbs} label="Yo'l" />
            </div>
            <div className="min-w-0 flex-1 truncate text-sm font-semibold lg:hidden">{active?.item.label ?? s.appName}</div>

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label={s.search}
                className="flex h-[var(--mk-h-md)] items-center gap-2 rounded-full border border-line bg-surface-2 px-2.5 text-sm text-subtle transition-colors hover:border-line-strong hover:text-muted md:w-56"
              >
                <Icon name="search" size={15} />
                <span className="hidden flex-1 text-left md:inline">{s.search}</span>
                <span className="hidden items-center gap-0.5 md:flex">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd>
                </span>
              </button>

              <div role="radiogroup" aria-label={s.theme} className="hidden items-center rounded-full border border-line p-0.5 sm:flex">
                {(["light", "dark"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={theme === m}
                    aria-label={m === "light" ? s.themeLight : s.themeDark}
                    title={m === "light" ? s.themeLight : s.themeDark}
                    onClick={() => setTheme(m)}
                    className={cn("grid h-7 w-8 place-items-center rounded-full transition-colors", theme === m ? "bg-primary text-primary-fg" : "text-muted hover:text-fg")}
                  >
                    <Icon name={m === "light" ? "sun" : "moon"} size={15} />
                  </button>
                ))}
              </div>

              {/* Bell: D2 NotificationBell (new orders/leads from SignalCenter polling) */}
              <NotificationBell label={s.notifications} fallbackUnread={unreadNotifications} />

              <DropdownMenu
                align="end"
                minWidth={220}
                header={
                  <div>
                    <p className="truncate text-sm font-semibold">{user.name}</p>
                    <p className="truncate text-xs text-subtle">{user.email ?? user.roleLabel}</p>
                  </div>
                }
                items={[
                  { id: "password", label: s.changePassword, icon: "lock", href: "/account/password" },
                  ...(canSettings ? [{ id: "settings", label: s.settings, icon: "settings" as const, href: "/settings" }] : []),
                  { id: "theme", label: theme === "dark" ? s.themeLight : s.themeDark, icon: theme === "dark" ? "sun" : "moon", onSelect: () => setTheme(theme === "dark" ? "light" : "dark") },
                ]}
                trigger={(p) => (
                  <button {...p} type="button" aria-label={s.userMenu} className="flex h-[var(--mk-h-md)] items-center gap-2 rounded-full pl-0.5 pr-1 hover:bg-hover xl:pr-2.5">
                    <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-fg">{initials(user.name)}</span>
                    <span className="hidden text-left leading-tight xl:block">
                      <span className="block text-sm font-medium">{user.name}</span>
                      <span className="block text-2xs text-subtle">{user.roleLabel}</span>
                    </span>
                  </button>
                )}
              />

              <form action={logoutAction} method={typeof logoutAction === "string" ? "post" : undefined}>
                <button type="submit" className="flex h-[var(--mk-h-md)] items-center gap-1.5 rounded-full border border-line-strong px-3 text-sm font-medium text-fg hover:border-danger-line hover:bg-danger-soft hover:text-danger-fg" aria-label={s.logout}>
                  <Icon name="logout" size={15} />
                  <span className="hidden sm:inline">{s.logout}</span>
                </button>
              </form>
            </div>
          </header>

          <div className="flex min-h-0 flex-1">
            <main id="mk-main" tabIndex={-1} className="mk-scroll relative min-w-0 flex-1 overflow-y-auto focus:outline-none">
              <div className="mx-auto w-full max-w-[1600px] p-4 md:p-6">{children}</div>
            </main>
          </div>
        </div>
      </div>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} side="left" size="sm" title={<span className="flex items-center gap-2.5"><Logo size={30} />{s.appName}</span>}>
        <NavTree nav={nav} pathname={pathname} tone="plain" />
      </Drawer>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} />
    </ToastProvider>
  );
}
