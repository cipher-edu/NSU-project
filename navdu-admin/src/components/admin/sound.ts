"use client";
/** Shared new-order sound: WebAudio beep + persisted on/off preference (U1-06). */
const KEY = "mk-order-sound";
const EVT = "mk-sound-change";

export function getSoundPref(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setSoundPref(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new CustomEvent(EVT, { detail: on }));
}
export function onSoundPref(cb: (on: boolean) => void) {
  const h = (e: Event) => cb((e as CustomEvent<boolean>).detail);
  const s = (e: StorageEvent) => e.key === KEY && cb(e.newValue === "1");
  window.addEventListener(EVT, h);
  window.addEventListener("storage", s);
  return () => {
    window.removeEventListener(EVT, h);
    window.removeEventListener("storage", s);
  };
}

/** Returns false when the browser blocked audio (autoplay policy) so the UI can ask for a click. */
export async function beep(): Promise<boolean> {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
    if (ctx.state !== "running") {
      void ctx.close();
      return false;
    }
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.18);
    });
    setTimeout(() => void ctx.close(), 800);
    return true;
  } catch {
    return false;
  }
}
