import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Blocks, { A } from "@/components/Blocks";
import { Split } from "@/components/Effects";
import { getSite } from "@/lib/cms";
import { ALIASES, breadcrumb, getPages, pagePaths } from "@/lib/content";
import { localHref, type Lang } from "@/lib/i18n";
import { sectionFor } from "@/lib/sections";
import { alternates, openGraph, seoMetadata } from "@/lib/seo";

type Hero = { title?: string; subtitle?: string; image?: string; cta?: { label: string; href: string } };

// Ichki namoyish sahifalari (blok va hero demolari) saytda ochilmaydi.
export const HIDDEN = ["/pages/blocks-demo", "/pages/home-hero"];

// Build vaqtida mavjud sahifalar oldindan quriladi; admin'da keyin qo'shilganlari so'rov paytida
// (dynamicParams standart qiymati — true) yaratiladi, noma'lum yo'l esa notFound() → 404.
export const contentParams = async () =>
  [...(await pagePaths()), ...Object.keys(ALIASES)]
    .filter((p) => p !== "/")
    .filter((p) => !HIDDEN.includes(p))
    .map((p) => ({ slug: p.split("/").filter(Boolean) }));

export async function contentMetadata(lang: Lang, slug: string[]): Promise<Metadata> {
  const path = "/" + slug.join("/");
  if (HIDDEN.includes(path)) return {};
  const page = (await getPages(lang))[path];
  if (!page) return {};
  const og = await openGraph(lang);
  const seo = seoMetadata(page.seo);
  return {
    title: page.title,
    description: page.lead || page.desc || undefined,
    alternates: alternates(lang, path),
    openGraph: page.seo?.ogImage ? { ...og, images: [page.seo.ogImage] } : og,
    ...seo,
  };
}

export default async function ContentPage({ lang, slug }: { lang: Lang; slug: string[] }) {
  const path = "/" + slug.join("/");
  if (ALIASES[path]) redirect(localHref(lang, ALIASES[path]));
  const page = (await getPages(lang))[path];
  if (!page || HIDDEN.includes(path)) notFound();
  const { t, contact: CONTACT, home } = await getSite(lang);
  const L = (href: string) => localHref(lang, href);
  // Kontentdagi havolalar allaqachon tilga moslangan.
  const here = L(path);
  const crumbs = await breadcrumb(lang, path);
  const sec = sectionFor(path);

  // Birinchi blok "hero" bo'lsa (va yashirin bo'lmasa), u sahifa sarlavhasi bilan birlashtiriladi.
  const blocks = (page.blocks ?? []).filter((b) => !b.hidden);
  const hero = blocks[0]?.type === "hero" ? (blocks[0] as unknown as Hero) : null;
  const rest = hero ? blocks.slice(1) : blocks;
  const lead = page.lead || hero?.subtitle;
  const image = hero?.image || home.facultyImages[path] || sec.img;
  const variant = sec.variant;
  const withMedia = variant === "monument" || variant === "split" || variant === "band";

  // "Keyingi sahifa": yon menyudagi navbatdagi bo'lim.
  const items = page.nav?.items ?? [];
  const at = items.findIndex((n) => n.href === here);
  const next = items.length > 1 ? items[(at + 1) % items.length] : null;

  return (
    <main id="main" className="page" data-hue={sec.hue} data-section={sec.key}>
      <header className={`page__hero page__hero--${variant}`}>
        {withMedia && (
          <div className="page__media">
            <img data-speed="0.12" src={image} alt="" />
          </div>
        )}
        <div className="page__inner">
          <div className="page__top">
            <p className="page__sec">
              <span>{sec.no}</span> {t[sec.name]}
            </p>
            <nav className="crumbs" aria-label={t["common.breadcrumbs"]}>
              <Link href={L("/")}>{t["common.home"]}</Link>
              {crumbs.map((c) => (
                <Link key={c.href} href={c.href}>
                  {c.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="page__head">
            {page.tag && <p className="eyebrow">{page.tag}</p>}
            <Split as="h1">{page.title}</Split>
            {lead && <p className="lead">{lead}</p>}
            {hero?.subtitle && page.lead && hero.subtitle !== page.lead && <p className="page__sub">{hero.subtitle}</p>}
            <div className="page__meta">
              {hero?.cta && (
                <A className="btn btn--gold" href={hero.cta.href}>
                  {hero.cta.label}
                </A>
              )}
              {page.date && <time>{page.date}</time>}
            </div>
          </div>
          {variant === "contact" && (
            <div className="page__contact">
              <a href={`tel:${CONTACT.tel}`}>{CONTACT.phone}</a>
              <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
              <p>{t["site.address"]}</p>
            </div>
          )}
        </div>
        {variant === "type" && (
          <span className="page__ghost" aria-hidden="true">
            {sec.no}
          </span>
        )}
      </header>

      <div className={`page__inner page__body${page.nav ? " has-nav" : ""}`}>
        {rest.length > 0 ? (
          <Blocks blocks={rest} lang={lang} />
        ) : (
          /* Fakultet va yangilik sahifalari: tozalangan HTML */
          <article className="prose" dangerouslySetInnerHTML={{ __html: page.html }} />
        )}
        {page.nav && (
          <aside className="sidenav" data-lenis-prevent>
            <h2>{page.nav.title}</h2>
            <ul>
              {page.nav.items.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className={n.href === here ? "is-active" : ""}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {next && (
        <Link className="pnext" href={next.href} data-cursor={t["page.cursorNext"]}>
          <span className="pnext__label">{t["page.next"]}</span>
          <span className="pnext__title">{next.label}</span>
          <span className="pnext__arrow" aria-hidden="true">
            →
          </span>
        </Link>
      )}
    </main>
  );
}
