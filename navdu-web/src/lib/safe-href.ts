/**
 * Dinamik havolalarni tekshirish (defense-in-depth):
 * faqat `/...`, `#...`, `?....`, `https://`, `http://`, `mailto:`, `tel:` ruxsat;
 * `javascript:`, `data:`, `vbscript:` hamda protokol-nisbiy `//` va `/\` bloklanadi.
 */
export function safeHref(raw: string | null | undefined, fallback = "#"): string {
  const s = (raw ?? "").trim();
  if (!s) return fallback;
  const probe = s.replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").toLowerCase();
  if (/^[/\\]{2}/.test(probe)) return fallback;
  if (probe.startsWith("/") || probe.startsWith("#") || probe.startsWith("?")) return s;
  const m = /^([a-z][a-z0-9+.-]*):/.exec(probe);
  if (m && ["http", "https", "mailto", "tel"].includes(m[1])) return s;
  return fallback;
}
