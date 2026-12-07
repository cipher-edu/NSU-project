/** Formatting helpers shared by UI and screens. Money = integer so'm. */

/** 12000 → "12 000" (regular spaces, grouping by 3). */
export function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "";
  const neg = n < 0;
  const s = Math.trunc(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return neg ? `-${s}` : s;
}

/** 12000 → "12 000 so'm" */
export function formatMoney(n: number | null | undefined, currency = "so'm"): string {
  if (n == null) return "—";
  return `${formatNumber(n)} ${currency}`;
}

/** "12 000" / "12,000" / "12000 so'm" → 12000; empty → null. */
export function parseMoney(s: string): number | null {
  const digits = s.replace(/[^\d-]/g, "");
  if (!digits || digits === "-") return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Date | ISO → "05.12.2026" */
export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00` : d) : d;
  if (Number.isNaN(x.getTime())) return "";
  return `${pad(x.getDate())}.${pad(x.getMonth() + 1)}.${x.getFullYear()}`;
}

/** Date | ISO → "05.12.2026 14:30" */
export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(x.getTime())) return "";
  return `${formatDate(x)} ${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

/** Date → "2026-12-05" (local) */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2026-12-05" → local Date */
export function fromIsoDate(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "+998901234567" → "+998 90 123 45 67" */
export function formatPhone(p: string | null | undefined): string {
  if (!p) return "";
  const d = p.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("998")) return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  return p;
}
