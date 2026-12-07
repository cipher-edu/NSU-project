// t.me/s/<kanal> ommaviy ko'rinishidan ikki kanalning so'nggi N kunlik postlarini yig'adi.
// Stikerlar (stiker-postlar, animatsion/maxsus emoji, bezak belgilar) tozalanadi.
// Ishga tushirish:  node scripts/telegram/fetch.mjs [kunlar=10]
// Natija: src/content/telegram.json + public/tg/*.jpg
import { mkdir, writeFile, readdir, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHANNELS = [
  { code: "nsu", handle: "NavDU_NavSU", name: "NDU — Navoiy davlat universiteti" },
  { code: "yi", handle: "NavDU_YI", name: "NavDU_YI" },
];
const DAYS = Number(process.argv[2] ?? 10);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const IMG_DIR = path.join(ROOT, "public/tg");
const OUT = path.join(ROOT, "src/content/telegram.json");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36";

const since = Date.now() - DAYS * 864e5;

async function get(url, binary = false) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      if (!r.ok) throw new Error(r.status + " " + url);
      return binary ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
    }
  }
}

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

// <div class="...message_text..."> ichidagi HTMLni div chuqurligini sanab ajratadi.
function innerDiv(html, marker) {
  const at = html.indexOf(marker);
  if (at < 0) return "";
  const start = html.indexOf(">", at) + 1;
  const re = /<(\/?)div\b[^>]*>/g;
  re.lastIndex = start;
  let depth = 1, m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index);
  }
  return html.slice(start);
}

// Emoji, bayroq, bezak belgilar va stiker-simvollarni olib tashlaydi (matn va raqamlar saqlanadi).
const PICTO = /\p{Emoji_Presentation}|\p{Extended_Pictographic}(?=️)|[\u{1F1E6}-\u{1F1FF}]|[\u{1F300}-\u{1FAFF}]|[←-⇿⌀-⏿■-◿☀-➿⬀-⯿]|[‍️⃣]/gu;
// Kanal ba'zan turk harflari bilan yozadi (ş, ç, ö, ğ) — rasmiy o'zbek lotin imlosiga keltiramiz.
const LATIN = { ş: "sh", Ş: "Sh", ç: "ch", Ç: "Ch", ö: "o‘", Ö: "O‘", ğ: "g‘", Ğ: "G‘", ü: "u", Ü: "U", ı: "i", İ: "I" };
// Bosh harf yonida bosh harf bo'lsa (KAŞF), almashtirish ham bosh harfda bo'ladi (KASHF).
const fixLatin = (t) =>
  t.replace(/[şŞçÇöÖğĞüÜıİ]/g, (c, i, str) => {
    const r = LATIN[c];
    const up = c !== c.toLowerCase() || c === "İ";
    if (!up || r.length < 2 && !/[‘]/.test(r)) return r;
    const near = (j) => /\p{Lu}/u.test(str[j] ?? "");
    return near(i - 1) || near(i + 1) ? r.toUpperCase() : r;
  });
// Universitet nomi hamma joyda "NDU" ko'rinishida (kanal nomlari va havolalar o'zgarmaydi).
// Apostroflar bir xil: o‘ g‘ (U+2018), tutuq belgisi ’ (U+2019).
const apos = (h) =>
  h
    .split(/(<[^>]*>)/)
    .map((t) =>
      t.startsWith("<")
        ? t
        : t
            .replace(/\u02bb/g, "\u2018")
            .replace(/(?<=[oOgG])['\u2019\u02bc`\u00b4](?=\p{L})/gu, "\u2018")
            .replace(/(?<=\p{L})['\u02bc`\u00b4](?=\p{L})/gu, "\u2019"),
    )
    .join("");
const brand = (t) => t.replace(/(?<![\/@])NavDU(?!_)/g, "NDU");
const stripEmoji = (t) =>
  apos(brand(fixLatin(t)))
    .replace(PICTO, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]+|[ \t]+$/gm, "");

// Telegram HTMLini xavfsiz, sodda HTMLga keltiradi.
function clean(raw) {
  let h = raw
    .replace(/<i class="emoji"[^>]*>\s*<b>([^<]*)<\/b>\s*<\/i>/g, "$1")
    .replace(/<tg-emoji[^>]*>([\s\S]*?)<\/tg-emoji>/g, "$1")
    .replace(/<tg-spoiler[^>]*>([\s\S]*?)<\/tg-spoiler>/g, "$1")
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>/g, (_, href) => {
      const u = decode(href);
      return /^(https?:|mailto:|tel:)/i.test(u)
        ? `<a href="${u.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">`
        : "<a>";
    })
    .replace(/<(\/?)(b|strong|i|em|u|s|code|pre|blockquote)\b[^>]*>/g, "<$1$2>")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<(?!\/?(?:a|b|strong|i|em|u|s|code|pre|blockquote)\b)[^>]*>/g, "");
  return stripEmoji(h).trim();
}

const plain = (h) => decode(h.replace(/<[^>]+>/g, "")).replace(/[ \t]+/g, " ").trim();

function parse(html) {
  const chunks = html.split('<div class="tgme_widget_message_wrap').slice(1);
  const posts = [];
  for (const c of chunks) {
    const id = c.match(/data-post="[^/"]+\/(\d+)"/)?.[1];
    const date = c.match(/tgme_widget_message_date"[^>]*><time datetime="([^"]+)"/)?.[1];
    if (!id || !date) continue;
    const text = clean(innerDiv(c, 'class="tgme_widget_message_text js-message_text'));
    const photos = [...c.matchAll(/tgme_widget_message_photo_wrap[^"]*"[^>]*background-image:url\('([^']+)'\)/g)].map((m) => m[1]);
    const thumbs = [...c.matchAll(/tgme_widget_message_video_thumb"[^>]*background-image:url\('([^']+)'\)/g)].map((m) => m[1]);
    const views = c.match(/tgme_widget_message_views">([^<]+)</)?.[1] ?? "";
    const sticker = /tgme_widget_message_sticker|tgme_widget_message_roundvideo|data-sticker/.test(c);
    posts.push({ id: +id, date, text, photos, thumbs, sticker, video: /tgme_widget_message_video_player|<video/.test(c), views });
  }
  return posts;
}

// Kanal ikki xil yozuvda yozadi (sh/ş, ch/ç, o‘/ö) — tasniflash uchun bir xillashtiramiz.
const norm = (s) =>
  s.toLowerCase().replace(/ş/g, "sh").replace(/ç/g, "ch").replace(/ö/g, "o").replace(/ğ/g, "g").replace(/[’‘ʼ`']/g, "");

const CATS = [
  ["Sport", /\bsport|musobaqa|chempion|medal|gandbol|shaxmat|turnir/],
  ["Tabrik", /muborak|tabrik|bayram/],
  ["E’lon", /\belon|tanlov|taklif etamiz|diqqatiga|arizalar|start berildi|bellashuv/],
  ["Ilm-fan", /ilmiy|konferensiya|forum|seminar|tadqiqot|olimpiada|innovats/],
  ["Xalqaro", /xalqaro|xorij|koreys|delegatsiya|memorandum/],
  ["Talabalar hayoti", /talaba/],
];

const strip = (s) => s.replace(/^[^\p{L}\p{N}"“«]+/u, "").replace(/[^\p{L}\p{N}!?.)"”»]+$/u, "").trim();
const isTags = (l) => l.split(/\s+/).every((w) => /^#/.test(w) || !/[\p{L}\p{N}]/u.test(w));
// "Telegram | Instagram | Facebook | YouTube" kabi imzo satrlari
const isFooter = (l) => (l.match(/\|/g) ?? []).length >= 2 && l.length < 90;

// Hammasi bosh harfda yozilgan sarlavhalarni gap shakliga keltiradi (NDU kabi qisqartmalar saqlanadi).
function sentenceCase(t) {
  const letters = t.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");
  if (letters.length < 8 || upper.length / letters.length < 0.6) return t;
  let out = t.toLowerCase().replace(/\bndu\b/g, "NDU");
  return out.replace(/\p{L}/u, (c) => c.toUpperCase());
}
// So'z chegarasida qirqadi, oxiridagi bog'lovchi belgilarni (2-, va h.k.) olib tashlaydi.
function trimTitle(t) {
  return t.replace(/\s+\S*$/, "").replace(/[\s,;:\-–—]+$/, "").replace(/\s+\S{1,2}$/, "");
}

function shape(p, images, ch) {
  const lines = p.text.split("\n").map((h) => ({ h: h.trim(), t: plain(h) })).filter((l) => !isFooter(l.t));
  const k = lines.findIndex((l) => l.t && !isTags(l.t) && strip(l.t));
  if (k < 0 || /^https?:/i.test(strip(lines[k].t))) return null; // faqat havola yoki teglar
  let title = strip(lines[k].t);
  title = sentenceCase(title);
  let body = lines.slice(k + 1);
  if (title.length > 130) {
    // Birinchi satr butun xatboshi bo'lsa — birinchi gapni sarlavha qilamiz, matn to'liq qoladi.
    const cut = title.search(/[.!?](\s|$)/);
    title = cut > 30 && cut < 130 ? title.slice(0, cut + 1) : trimTitle(title.slice(0, 100)) + "…";
    body = lines.slice(k);
  }
  body = body.filter((l) => !(l.t && isTags(l.t)));
  while (body.length && !body[0].t) body.shift();
  while (body.length && !body.at(-1).t) body.pop();

  // Bo'sh satrlar — xatboshi, yakka yangi satr — <br>
  const paras = [];
  let cur = [];
  for (const l of body) {
    if (l.t) cur.push(l.h);
    else if (cur.length) paras.push(cur), (cur = []);
  }
  if (cur.length) paras.push(cur);
  const html = paras.map((p) => "<p>" + p.join("<br>") + "</p>").join("\n");

  const leadSrc = body.map((l) => strip(l.t)).filter((t) => t && !/^https?:/.test(t)).join(" ");
  const lead = leadSrc.length > 210 ? leadSrc.slice(0, 210).replace(/\s+\S*$/, "") + "…" : leadSrc;
  const all = plain(p.text);
  const tags = [...new Set([...all.matchAll(/#[\p{L}\p{N}_]+/gu)].map((m) => m[0]))];
  const tag = CATS.find(([, re]) => re.test(norm(title + " " + leadSrc.slice(0, 200))))?.[0] ?? "Universitet";
  return {
    id: `${ch.code}-${p.id}`,
    channel: ch.code,
    url: `https://t.me/${ch.handle}/${p.id}`,
    date: p.date,
    title,
    lead,
    tag,
    tags,
    html,
    images,
    video: p.video,
    views: p.views,
    minutes: Math.max(1, Math.round(all.split(/\s+/).length / 180)),
  };
}

// ── Yig'ish ──
async function collect(ch) {
  let before = null;
  const all = new Map();
  for (let page = 0; page < 40; page++) {
    const html = await get(`https://t.me/s/${ch.handle}${before ? `?before=${before}` : ""}`);
    const posts = parse(html);
    if (!posts.length) break;
    posts.forEach((p) => all.set(p.id, p));
    const oldest = posts.reduce((a, b) => (a.id < b.id ? a : b));
    console.log(`[${ch.handle}] sahifa ${page + 1}: ${posts.length} post, eng eskisi ${oldest.date}`);
    if (Date.parse(oldest.date) < since) break;
    before = oldest.id;
  }
  return [...all.values()].filter((p) => Date.parse(p.date) >= since);
}

await mkdir(IMG_DIR, { recursive: true });
const keep = new Set();
const out = [];
let total = 0;
let skippedStickers = 0;
for (const ch of CHANNELS) {
  const fresh = await collect(ch);
  total += fresh.length;
  for (const p of fresh) {
    if (p.sticker && plain(p.text).length < 40) {
      skippedStickers++;
      continue;
    }
    if (plain(p.text).length < 40) continue; // matnsiz (faqat rasm) postlar yangilik emas
    if (!shape(p, [], ch)) continue;
    const srcs = p.photos.length ? p.photos : p.thumbs;
    const images = [];
    for (let i = 0; i < srcs.length; i++) {
      const name = `${ch.code}-${p.id}-${i + 1}.jpg`;
      const file = path.join(IMG_DIR, name);
      try {
        if (!existsSync(file)) await writeFile(file, await get(srcs[i], true));
        images.push(`/tg/${name}`);
        keep.add(name);
      } catch (e) {
        console.warn("rasm yuklanmadi:", ch.handle, p.id, e.message);
      }
    }
    out.push(shape(p, images, ch));
  }
}
// Ikkala kanalda ham chiqqan bir xil postlar bitta bo'lib qoladi (birinchi kanal ustun).
const seen = new Set();
const unique = out.filter((p) => {
  const key = (p.title + p.lead).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 90);
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});
out.length = 0;
out.push(...unique);
out.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

// Kanallar vaqtincha ochilmasa, mavjud yangiliklarni o'chirib yubormaslik uchun to'xtaymiz.
if (!out.length) throw new Error("Birorta ham yangilik topilmadi — fayllar o'zgartirilmadi");

for (const f of await readdir(IMG_DIR)) if (!keep.has(f)) await unlink(path.join(IMG_DIR, f));
await writeFile(
  OUT,
  JSON.stringify({ channels: CHANNELS, fetchedAt: new Date().toISOString(), days: DAYS, posts: out }, null, 1),
);
console.log(
  `\n${out.length} ta yangilik (${total} postdan, ${skippedStickers} ta stiker-post o'tkazib yuborildi), ${keep.size} ta rasm → ${path.relative(ROOT, OUT)}`,
);
