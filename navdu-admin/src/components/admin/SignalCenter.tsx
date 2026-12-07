"use client";
/**
 * SignalCenter (U1-06): new leads signal on every admin page.
 * - Polls getSignals() every 15 s while visible, every 60 s in a hidden tab (still beeps).
 * - Publishes counts/items to signal-store → topbar bell (NotificationBell in AdminShell); "(N)" in the tab title.
 * - Sound preference persists (localStorage); if the browser blocks audio, a banner asks for one click.
 * Mounted from (admin)/template.tsx because the shell layout belongs to D1.
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSignals, type Signals } from "@/app/(admin)/_lib/signal-actions";
import { toast } from "./_temp-ui";
import { beep, getSoundPref, onSoundPref } from "./sound";
import { publishSignals } from "./signal-store";

const SEEN_KEY = "mk-signal-seen";
const VISIBLE_MS = 15_000;
const HIDDEN_MS = 60_000;

export function SignalCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<Signals | null>(null);
  const [sound, setSound] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    setSound(getSoundPref());
    return onSoundPref(setSound);
  }, []);

  const poll = useCallback(async () => {
    let r;
    try {
      r = await getSignals();
    } catch {
      return;
    }
    if (!r.ok) return;
    const d = r.data;
    setData(d);
    publishSignals(d);
    if (!seen.current) {
      try {
        seen.current = new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
      } catch {
        seen.current = new Set();
      }
      // first load in this tab: everything currently listed counts as seen
      if (!seen.current.size) d.items.forEach((i) => seen.current!.add(i.id));
    }
    const fresh = d.items.filter((i) => !seen.current!.has(i.id));
    if (fresh.length) {
      fresh.forEach((i) => seen.current!.add(i.id));
      try {
        sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-200)));
      } catch {
        /* ignore */
      }
      toast.info(`Yangi ariza: ${fresh.length} ta`);
      if (getSoundPref()) setBlocked(!(await beep()));
      // refresh the board/list behind the user when they are on it
      if (pathname.startsWith("/leads") || pathname === "/") router.refresh();
    }
  }, [pathname, router]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let alive = true;
    const loop = async () => {
      try {
        await poll();
      } catch {
        /* tarmoq xatosi pollingni to'xtatmasin */
      }
      if (alive) t = setTimeout(loop, document.visibilityState === "visible" ? VISIBLE_MS : HIDDEN_MS);
    };
    void loop();
    const vis = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(t);
        void loop();
      }
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      alive = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [poll]);

  const count = data?.newLeads ?? 0;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = count ? `(${count}) ${base}` : base;
  }, [count, pathname]);

  if (!data || !data.enabled || !(blocked && sound)) return null;
  // Count and list live in the topbar bell (AdminShell ← useSignals). Here only the "audio blocked" hint.
  return (
    <div className="fixed right-4 bottom-4 z-[55] print:hidden">
      <button type="button" onClick={() => void beep().then((ok) => setBlocked(!ok))} className="rounded-full bg-[var(--mk-warning-soft)] px-3 py-1.5 text-xs text-[var(--mk-warning-fg)] shadow">
        🔕 Brauzer ovozni to&apos;xtatdi — yoqish uchun bosing
      </button>
    </div>
  );
}
