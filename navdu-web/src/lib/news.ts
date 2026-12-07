import { getDict, getNewsData, getSite } from "@/lib/cms";
import { fill, withLang, type Dict, type Lang, type UiKey } from "@/lib/i18n";

// Yangiliklar admin paneldan (src/lib/cms.ts) olinadi; zaxira — src/content/telegram.json
// (t.me/NavDU_NavSU va t.me/NavDU_YI arxivi, scripts/telegram/fetch.mjs — endi ishlatilmaydi).
export type NewsItem = {
  id: string;
  channel: string;
  channelName: string;
  channelHandle: string;
  href: string;
  url: string;
  date: string;
  dateLabel: string;
  timeLabel: string;
  title: string;
  lead: string;
  tag: string;
  tags: string[];
  html: string;
  images: string[];
  video: boolean;
  views: string;
  minutes: number;
};

// Sana Toshkent vaqti (UTC+5) bo'yicha ko'rsatiladi.
function local(iso: string, t: Dict) {
  const ms = Date.parse(iso);
  const d = new Date((Number.isNaN(ms) ? 0 : ms) + 5 * 3600e3);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    dateLabel: fill(t["date.long"], {
      day: d.getUTCDate(),
      month: t[`date.monthInDate.${d.getUTCMonth() + 1}` as UiKey],
      year: d.getUTCFullYear(),
    }),
    timeLabel: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

// Ruknlar o'zbekcha saqlanadi; ko'rsatishda tarjima qilinadi.
const TAGS: Record<string, UiKey> = {
  Sport: "tag.sport",
  Tabrik: "tag.congrats",
  "E’lon": "tag.announcement",
  "Ilm-fan": "tag.science",
  Xalqaro: "tag.international",
  "Talabalar hayoti": "tag.students",
  Universitet: "tag.university",
};

export type Channel = { code: string; name: string; handle: string; url: string };

/** Yangilik kanallari (Telegram). Admin'da yozilgan yangiliklar (`admin`) kanalga bog'lanmagan. */
export async function getChannels(lang: Lang): Promise<Channel[]> {
  const { channels } = await getNewsData(lang);
  const seen = new Set<string>();
  return channels
    .filter((c) => {
      if (c.code === "admin" || !c.handle) return false;
      const key = c.handle.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((c) => ({ ...c, url: `https://t.me/${c.handle}` }));
}

/** Postlar matni tarjima qilinmaydi: faqat sana, rukn, kanal nomi va havola tilga moslanadi. */
export async function getNews(lang: Lang): Promise<NewsItem[]> {
  const [data, t] = await Promise.all([getNewsData(lang), getDict(lang)]);
  const byCode = Object.fromEntries(data.channels.map((c) => [c.code, c]));
  return data.posts.map((p) => {
    const ch = byCode[p.channel];
    return {
      ...p,
      tag: TAGS[p.tag] ? t[TAGS[p.tag]] : p.tag,
      channelName: p.channel === "nsu" || !ch ? t["news.channelName"] : ch.name,
      channelHandle: ch?.handle ?? "",
      href: withLang(lang, `/news/${p.id}`),
      ...local(p.date, t),
    };
  });
}

export const newsIds = async () => (await getNewsData("uz")).posts.map((p) => String(p.id));

/** Footer va Header uchun yangilik kanallari ro'yxati (site.contact.newsChannels). */
export const newsChannelLinks = async (lang: Lang) => (await getSite(lang)).contact.newsChannels;

export type NewsCardData = Pick<NewsItem, "id" | "channel" | "channelHandle" | "href" | "title" | "lead" | "tag" | "dateLabel" | "minutes" | "views" | "video"> & {
  img: string | null;
  photos: number;
};

export const toCard = (n: NewsItem): NewsCardData => ({
  id: n.id,
  channel: n.channel,
  channelHandle: n.channelHandle,
  href: n.href,
  title: n.title,
  lead: n.lead,
  tag: n.tag,
  dateLabel: n.dateLabel,
  minutes: n.minutes,
  views: n.views,
  video: n.video,
  img: n.images[0] ?? null,
  photos: n.images.length,
});
