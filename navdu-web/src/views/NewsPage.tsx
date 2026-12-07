import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Split } from "@/components/Effects";
import { NewsBrowser } from "@/components/News";
import TelegramBanner from "@/components/NewsBanner";
import { rich } from "@/components/rich";
import { fill, localHref, type Lang } from "@/lib/i18n";
import { getDict } from "@/lib/cms";
import { getChannels, getNews, toCard } from "@/lib/news";
import { alternates, openGraph } from "@/lib/seo";

export async function newsPageMetadata(lang: Lang): Promise<Metadata> {
  const t = await getDict(lang);
  return { title: t["news.metaTitle"], description: t["news.metaDescription"], alternates: alternates(lang, "/news"), openGraph: await openGraph(lang) };
}

export default async function NewsPage({ lang }: { lang: Lang }) {
  const [t, news, CHANNELS] = await Promise.all([getDict(lang), getNews(lang), getChannels(lang)]);
  const newsTags = [...new Set(news.map((n) => n.tag))];
  return (
    <main id="main" className="page npage" data-hue="slate">
      <header className="page__hero page__hero--type">
        <div className="page__inner">
          <Link href={localHref(lang, "/")} className="nback">
            <ArrowLeft size={15} aria-hidden="true" /> {t["news.back"]}
          </Link>
          <p className="nkicker">
            <span className="npill">{t["news.press"]}</span> {t["news.kicker"]}
          </p>
          <Split as="h1">
            {rich(t["news.title"])}
          </Split>
          <p className="lead">
            {fill(t["news.lead"], { count: news.length })}{" "}
            {CHANNELS.map((c, i) => (
              <span key={c.code}>
                {i > 0 && ` ${t["news.and"]} `}
                <a href={c.url} target="_blank" rel="noopener noreferrer">
                  @{c.handle}
                </a>
              </span>
            ))}
            .
          </p>
          {lang !== "uz" && <p className="nnote">{t["news.uzOnly"]}</p>}
        </div>
        <span className="page__ghost" aria-hidden="true">
          07
        </span>
      </header>

      <div className="page__inner npage__body">
        <NewsBrowser items={news.map(toCard)} tags={newsTags} channels={CHANNELS.map((c) => ({ code: c.code, handle: c.handle }))} />
        <TelegramBanner lang={lang} />
      </div>
    </main>
  );
}
