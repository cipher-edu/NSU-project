import Link from "next/link";
import { getSite } from "@/lib/cms";
import { localHref, type Lang } from "@/lib/i18n";

export default async function NotFoundView({ lang }: { lang: Lang }) {
  const { t, menu } = await getSite(lang);
  const L = (href: string) => localHref(lang, href);
  const sections = menu.filter((m) => m.href && !m.external);
  return (
    <main id="main" className="page nf" data-hue="teal">
      <header className="page__hero page__hero--type">
        <div className="page__inner">
          <div className="page__head">
            <p className="eyebrow">{t["notFound.eyebrow"]}</p>
            <h1>{t["notFound.title"]}</h1>
            <p className="lead">{t["notFound.lead"]}</p>
          </div>
          <ul className="nf__links">
            <li>
              <Link href={L("/")}>{t["common.home"]}</Link>
            </li>
            {sections.map((m) => (
              <li key={m.label}>
                <Link href={m.href!}>{m.label}</Link>
              </li>
            ))}
            <li>
              <Link href={L("/news")}>{t["common.news"]}</Link>
            </li>
          </ul>
        </div>
        <span className="page__ghost" aria-hidden="true">
          404
        </span>
      </header>
    </main>
  );
}
