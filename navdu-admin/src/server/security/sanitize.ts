/** Matn tozalash (docs/reference-security.ts dan). Toza funksiyalar — Edge'da ham ishlaydi. */

const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const CONTROL_NO_LF = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
const ESCAPABLE = /[\u0000-\u001F\u007F-\u009F\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** Bir qatorli maydon: boshqaruv, CR/LF/TAB, zero-width va bidi belgilarini olib tashlaydi. */
export function cleanLine(s: string, max = 200): string {
  return s.replace(INVISIBLE, "").replace(CONTROL, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Ko'p qatorli izoh: \n saqlanadi, boshqaruv/yashirin belgilar olib tashlanadi. */
export function cleanMultiline(s: string, max = 1000): string {
  return s.replace(/\r\n?/g, "\n").replace(INVISIBLE, "").replace(CONTROL_NO_LF, " ").trim().slice(0, max);
}

/** Ko'p qatorli izoh (Telegram uchun): har qator "  | " bilan boshlanadi (soxta qatorlar yasab bo'lmaydi). */
export function quoteBlock(s: string, max = 1000): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE, "")
    .replace(CONTROL_NO_LF, " ")
    .slice(0, max)
    .split("\n")
    .map((l) => `  | ${l.trimEnd()}`)
    .join("\n");
}

/** Log/ogohlantirish uchun namuna: ≤max belgi, boshqaruv/bidi belgilar \uXXXX ko'rinishida. */
export function escapeSample(s: string, max = 120): string {
  const out = s
    .slice(0, max)
    .replace(ESCAPABLE, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return out.length > max ? `${out.slice(0, max)}…` : out;
}
