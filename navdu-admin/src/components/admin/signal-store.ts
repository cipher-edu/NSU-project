"use client";
/**
 * Shared client store for the new order/lead signal (U1-06).
 * SignalCenter (polling, in (admin)/template.tsx) publishes; the topbar bell in AdminShell subscribes.
 */
import { useSyncExternalStore } from "react";
import type { Signals } from "@/app/(admin)/_lib/signal-actions";

let current: Signals | null = null;
const subs = new Set<() => void>();

export function publishSignals(s: Signals) {
  current = s;
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}
export function useSignals(): Signals | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
