/**
 * Site cache invalidation (shartnoma 3/5): POST SITE_REVALIDATE_URL with JSON `{ secret, tags: ["cms"] }`
 * (+ header `x-revalidate-secret`). The site calls `revalidateTag("cms")`.
 *
 * Fire-and-forget: never throws, never blocks the admin request; failures are only logged.
 * Calls within 1.5 s are coalesced into one request (bulk edits, tree saves). Skipped when env is not set.
 */
const g = globalThis as unknown as { __navduRevalidate?: { timer: ReturnType<typeof setTimeout> | null } };
const state = (g.__navduRevalidate ??= { timer: null });

async function send(url: string, secret: string): Promise<void> {
  const timeouts = [5000, 10000];
  for (let i = 0; i < timeouts.length; i++) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret },
        body: JSON.stringify({ secret, tags: ["cms"] }),
        signal: AbortSignal.timeout(timeouts[i]),
        cache: "no-store",
        redirect: "error",
      });
      if (r.ok) return;
      if (r.status < 500) return void console.warn(`[revalidate] site answered ${r.status}`);
      throw new Error(`HTTP ${r.status}`);
    } catch (e: unknown) {
      if (i + 1 < timeouts.length) await new Promise((res) => setTimeout(res, 2000));
      else console.warn(`[revalidate] failed: ${e instanceof Error ? e.message : "error"}`);
    }
  }
}

/** Tells the public site that CMS content changed. Safe to call after every committed write. */
export function revalidateSite(): void {
  const url = process.env.SITE_REVALIDATE_URL?.trim();
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!url || !secret) return;
  if (state.timer) return; // already scheduled
  state.timer = setTimeout(() => {
    state.timer = null;
    void send(url, secret).catch(() => {});
  }, 1500);
}
