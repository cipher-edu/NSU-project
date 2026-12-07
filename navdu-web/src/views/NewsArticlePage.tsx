import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, Clock, Eye, Play, Send } from "lucide-react";
import { Split } from "@/components/Effects";
import { NewsCard, NewsGallery, ShareButton } from "@/components/News";
import TelegramBanner from "@/components/NewsBanner";
import { fill, localHref, type Lang } from "@/lib/i18n";
import { getDict } from "@/lib/cms";
import { getNews, newsIds, toCard } from "@/lib/news";
import { alternates, openGraph } from "@/lib/seo";

// Build vaqtidagi yangiliklar oldindan quriladi; admin'da keyin qo'shilganlari so'rov paytida yaratiladi.
export const newsParams = async () => (await newsIds()).map((id) => ({ id }));

const find = async (lang: Lang, id: string) => (await getNews(lang)).find((n) => String(n.id) === id);

export async function articleMetadata(lang: Lang, id: string): Promise<Metadata> {
  const n = await find(lang, id);
  if (!n) return {};
  return {
    title: n.title,
    description: n.lead || undefined,
    alternates: alternates(lang, `/news/${n.id}`),
    openGraph: { ...(await openGraph(lang)), title: n.title, description: n.lead || undefined, images: n.images.slice(0, 1), type: "article", publishedTime: n.date },
  };
}

export default async function NewsArticlePage({ lang, id }: { lang: Lang; id: string }) {
  const [t, news] = await Promise.all([getDict(lang), getNews(lang)]);
  const n = news.find((o) => String(o.id) === id);
  if (!n) notFound();
  const L = (href: string) => localHref(lang, href);
  // Postlar tarjima qilinmaydi: boshqa tildagi sahifada ular o'zbekcha deb belgilanadi.
  const postLang = lang === "uz" ? undefined : "uz";

  const [cover, ...photos] = n.images;
  const at = news.findIndex((o) => o.id === n.id);
  const newer = at > 0 ? news[at - 1] : null;
  const older = at < news.length - 1 ? news[at + 1] : null;
  const others = news.filter((o) => o.id !== n.id);
  const more = [...others.filter((o) => o.tag === n.tag), ...others.filter((o) => o.tag !== n.tag)].slice(0, 3);

  return (
    <main id="main" className="page art" data-hue="slate">
      <header className="art__head">
        <div className="art__wrap">
          <div className="art__top">
            <nav className="crumbs" aria-label={t["common.breadcrumbs"]}>
              <Link href={L("/")}>{t["common.home"]}</Link>
              <Link href={L("/news")}>{t["common.news"]}</Link>
              <span aria-current="page" title={n.title} lang={postLang}>
                {n.title}
              </span>
            </nav>
            <Link href={L("/news")} className="art__back">
              <ArrowLeft size={15} aria-hidden="true" /> {t["common.allNews"]}
            </Link>
          </div>

          <p className="art__meta">
            <span className="art__tag">{n.tag}</span>
            <span>
              <CalendarDays size={14} aria-hidden="true" />
              <time dateTime={n.date}>
                {n.dateLabel}, {n.timeLabel}
              </time>
            </span>
            <span>
              <Clock size={14} aria-hidden="true" />
              {fill(t["news.readingTime"], { n: n.minutes })}
            </span>
            {n.views && (
              <span>
                <Eye size={14} aria-hidden="true" />
                {fill(t["news.views"], { n: n.views })}
              </span>
            )}
          </p>

          <Split as="h1" className="art__title" lang={postLang}>
            {n.title}
          </Split>

          {lang !== "uz" && <p className="nnote">{t["news.uzOnly"]}</p>}

          <div className="art__foot">
            {n.url ? (
              <a className="art__source" href={n.url} target="_blank" rel="noopener noreferrer">
                <img src="/nsu/logo.png" alt="" width={40} height={38} />
                <span>
                  <b>{n.channelName}</b>
                  {n.channelHandle && <small>Telegram · @{n.channelHandle}</small>}
                </span>
              </a>
            ) : (
              /* Admin'da yozilgan yangilik: tashqi manba yo'q. */
              <span className="art__source">
                <img src="/nsu/logo.png" alt="" width={40} height={38} />
                <span>
                  <b>{n.channelName}</b>
                </span>
              </span>
            )}
            <ShareButton title={n.title} />
          </div>
        </div>
      </header>

      {cover && (
        <figure className="art__media">
          {n.video && n.url ? (
            <a className="art__video" href={n.url} target="_blank" rel="noopener noreferrer">
              <img src={cover} alt={n.title} />
              <span>
                <Play size={20} fill="currentColor" aria-hidden="true" /> {t["news.watchVideo"]}
              </span>
            </a>
          ) : (
            <NewsGallery images={[cover]} title={n.title} />
          )}
        </figure>
      )}

      <article className="art__body">
        {n.html && <div className="nprose" lang={postLang} dangerouslySetInnerHTML={{ __html: n.html }} />}
        {photos.length > 0 && <NewsGallery images={photos} title={n.title} />}
        <footer className="art__end">
          {n.tags.length > 0 ? (
            <ul className="art__tags">
              {n.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          {n.url && (
            <a className="art__orig" href={n.url} target="_blank" rel="noopener noreferrer">
              <Send size={15} aria-hidden="true" /> {t["news.original"]}
            </a>
          )}
        </footer>
      </article>

      {(newer || older) && (
        <nav className="art__pager" aria-label={t["news.pager"]}>
          {older ? (
            <Link href={older.href} className="art__pg art__pg--prev">
              <span>
                <ArrowLeft size={14} aria-hidden="true" /> {t["news.older"]}
              </span>
              <b lang={postLang}>{older.title}</b>
            </Link>
          ) : (
            <span />
          )}
          {newer ? (
            <Link href={newer.href} className="art__pg art__pg--next">
              <span>
                {t["news.newer"]} <ArrowRight size={14} aria-hidden="true" />
              </span>
              <b lang={postLang}>{newer.title}</b>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}

      <section className="art__more">
        <div className="art__wrap">
          <div className="art__morehead">
            <h2>{t["news.others"]}</h2>
            <Link className="m-link" href={L("/news")}>
              {t["common.allNews"]}
            </Link>
          </div>
          <div className="ngrid">
            {more.map((o) => (
              <NewsCard key={o.id} n={toCard(o)} />
            ))}
          </div>
          <TelegramBanner lang={lang} />
        </div>
      </section>
    </main>
  );
}
