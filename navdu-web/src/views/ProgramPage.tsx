import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Split } from "@/components/Effects";
import { getDict } from "@/lib/cms";
import { getPages } from "@/lib/content";
import { localHref, type Lang } from "@/lib/i18n";
import { findProgram, programPath, programPdf, type Level } from "@/lib/programs";
import { sectionFor } from "@/lib/sections";
import { alternates, openGraph } from "@/lib/seo";

type Params = { level: string; slug: string };

export async function programMetadata(lang: Lang, { level, slug }: Params): Promise<Metadata> {
  const p = await findProgram(lang, level, slug);
  if (!p) return {};
  const path = programPath(level as Level, slug);
  return { title: `${p.name} (${p.code})`, description: `${p.name} — ${p.code}. ${p.meta}`, alternates: alternates(lang, path), openGraph: await openGraph(lang) };
}

export default async function ProgramPage({ lang, level, slug }: Params & { lang: Lang }) {
  const p = await findProgram(lang, level, slug);
  if (!p) notFound();
  const t = await getDict(lang);
  const L = (href: string) => localHref(lang, href);
  const parentPath = `/pages/education/${level}`;
  const parent = (await getPages(lang))[parentPath] ?? { title: t["prog.all"], nav: null };
  const sec = sectionFor(parentPath);
  const pdf = programPdf(lang, level as Level, slug);

  return (
    <main id="main" className="page" data-hue={sec.hue} data-section={sec.key}>
      <header className="page__hero page__hero--type">
        <div className="page__inner">
          <div className="page__top">
            <p className="page__sec">
              <span>{sec.no}</span> {t[sec.name]}
            </p>
            <nav className="crumbs" aria-label={t["common.breadcrumbs"]}>
              <Link href={L("/")}>{t["common.home"]}</Link>
              <Link href={L(parentPath)}>{parent.title}</Link>
            </nav>
          </div>
          <div className="page__head">
            <p className="eyebrow">
              {parent.title} · {p.code}
            </p>
            <Split as="h1">{p.name}</Split>
            <div className="page__meta">
              <a className="btn btn--gold" href={pdf} target="_blank" rel="noopener">
                {t["prog.pdfOpen"]}
              </a>
              <a className="prog__download" href={pdf} download>
                {t["blocks.download"]} ↓
              </a>
            </div>
          </div>
        </div>
      </header>

      <div className={`page__inner page__body${parent.nav ? " has-nav" : ""}`}>
        <div className="prog">
          <dl className="prog__facts">
            {p.facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <nav className="prog__toc" aria-label={t["prog.toc"]}>
            {p.sections.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.title}
              </a>
            ))}
          </nav>
          {p.sections.map((s) => (
            <section key={s.id} id={s.id} className="prog__sec">
              <h2 className="b-heading">{s.title}</h2>
              {/* Matn extract.py da oq ro'yxat bo'yicha tozalangan. */}
              <div className="prose" dangerouslySetInnerHTML={{ __html: s.html }} />
            </section>
          ))}
          <div className="prog__apply">
            <Link className="btn btn--gold" href={L("/#ariza")}>
              {t["common.apply"]}
            </Link>
            <Link href={L(`/pages/admissions/${level}`)}>{t["common.admission"]} →</Link>
            <Link href={L(parentPath)}>← {t["prog.all"]}</Link>
          </div>
        </div>
        {parent.nav && (
          <aside className="sidenav" data-lenis-prevent>
            <h2>{parent.nav.title}</h2>
            <ul>
              {parent.nav.items.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className={n.href === L(parentPath) ? "is-active" : ""}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </main>
  );
}
