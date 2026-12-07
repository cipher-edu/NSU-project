"use client";
/**
 * Topbar bell (U1-06): new leads from SignalCenter (signal-store), sound toggle.
 * Rendered by AdminShell's header; the shell itself (sidebar) belongs to the director/D1.
 */
import { useEffect, useState } from "react";
import { DropdownMenu, EmptyState, IconButton, type MenuItem } from "@/components/ui";
import { beep, getSoundPref, onSoundPref, setSoundPref } from "./sound";
import { useSignals } from "./signal-store";
import { formatRelative } from "./types";

export function NotificationBell({ label = "Bildirishnomalar", fallbackUnread = 0 }: { label?: string; fallbackUnread?: number }) {
  const sig = useSignals();
  const [sound, setSound] = useState(false);
  useEffect(() => {
    setSound(getSoundPref());
    return onSoundPref(setSound);
  }, []);
  if (sig && !sig.enabled) return null;
  const count = sig ? sig.newLeads : fallbackUnread;

  const items: MenuItem[] = [];
  if (sig?.items.length) {
    for (const i of sig.items)
      items.push({
        id: i.id,
        href: i.href,
        icon: "inbox",
        label: (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{i.title}</span>
            <span className="truncate text-xs text-muted">
              {formatRelative(i.createdAt)}
              {i.subtitle ? ` · ${i.subtitle}` : ""}
            </span>
          </span>
        ),
      });
    items.push({ type: "separator", id: "sep" });
  }
  if (sig?.enabled) {
    items.push({ id: "leads", href: "/leads?f.status=new", icon: "inbox", label: `Yangi arizalar (${sig.newLeads})` });
    items.push({
      id: "sound",
      icon: "bell",
      checked: sound,
      label: sound ? "Ovoz yoqilgan" : "Ovozni yoqish",
      onSelect: () => {
        setSoundPref(!sound);
        if (!sound) void beep();
      },
    });
  }

  return (
    <DropdownMenu
      align="end"
      minWidth={320}
      header={
        <div>
          <p className="text-sm font-semibold">
            {label}
            {count ? ` · ${count} yangi` : ""}
          </p>
          {!sig?.items.length && <EmptyState compact icon="bell" title="Yangi ariza yo'q" />}
        </div>
      }
      items={items}
      trigger={(p) => (
        <span className="relative inline-flex">
          <IconButton {...p} icon="bell" label={count ? `${label}: ${count} ta yangi` : label} dot={count > 0} shape="pill" />
          {count > 0 && (
            <span aria-hidden className="pointer-events-none absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--mk-danger)] px-1 text-[10px] font-semibold tabular-nums text-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
      )}
    />
  );
}
