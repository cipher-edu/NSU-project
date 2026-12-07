import { Send } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { getDict } from "@/lib/cms";
import { getChannels } from "@/lib/news";

export default async function TelegramBanner({ lang }: { lang: Lang }) {
  const [t, CHANNELS] = await Promise.all([getDict(lang), getChannels(lang)]);
  if (!CHANNELS.length) return null;
  return (
    <section className="ntg">
      <div>
        <p className="eyebrow">{t["telegram.eyebrow"]}</p>
        <h2>{t["telegram.title"]}</h2>
        <p>{t["telegram.text"]}</p>
      </div>
      <div className="ntg__links">
        {CHANNELS.map((c) => (
          <a key={c.code} className="btn btn--gold" href={c.url} target="_blank" rel="noopener noreferrer">
            <Send size={16} aria-hidden="true" /> @{c.handle}
          </a>
        ))}
      </div>
    </section>
  );
}
