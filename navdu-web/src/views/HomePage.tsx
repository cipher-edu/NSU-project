import { CampusMap } from "@/components/CampusMap";
import type { Metadata } from "next";
import Link from "next/link";
import Journey from "@/components/Journey";
import { CountUp, Reveal } from "@/components/Client";
import { HGallery, HoverList, Split } from "@/components/Effects";
import { ContactForm } from "@/components/Interactive";
import { rich } from "@/components/rich";
import { getSite } from "@/lib/cms";
import { facultyList, getPages, newsList } from "@/lib/content";
import { localHref, type Lang } from "@/lib/i18n";
import { alternates, openGraph } from "@/lib/seo";

// Raqamlar, kampus statistikasi, foydali kartalar, galereya, fakultet suratlari va yashirin bo'limlar —
// admin "Bosh sahifa" sozlamasi (home.sections); zaxira qiymatlar src/lib/cms.ts da.
export const homeMetadata = async (lang: Lang): Promise<Metadata> => ({ alternates: alternates(lang, "/"), openGraph: await openGraph(lang) });

export default async function HomePage({ lang }: { lang: Lang }) {
  const [{ t, home }, pages, news, faculties] = await Promise.all([getSite(lang), getPages(lang), newsList(lang), facultyList(lang)]);
  const L = (href: string) => localHref(lang, href);
  const show = (id: string) => !home.hidden.includes(id);
  const [lead, ...rest] = news;
  const university = home.university;
  const stats = home.campus;
  const useful = home.useful.filter((u) => pages[u.href]);
  const gallery = home.gallery;
  // Postlar tarjima qilinmaydi: boshqa tildagi sahifada ular o'zbekcha deb belgilanadi.
  const postLang = lang === "uz" ? undefined : "uz";
  return (
    <main id="main">
      <Journey />

      <div id="portal" className="portal">
        {/* 01 — Bayonot va raqamlar */}
        {show("universitet") && (
        <section id="universitet" className="m-section m-intro">
          <div className="m-wrap">
            <Reveal className="m-label">
              <span>01</span> {t["common.university"]}
            </Reveal>
            <Split as="h2" className="m-statement">
              {rich(t["home.statement"])}
            </Split>
            <Reveal className="m-intro__foot">
              <p>{t["home.intro"]}</p>
              <Link className="m-link" href={L("/pages/about")}>
                {t["home.aboutLink"]}
              </Link>
            </Reveal>
            <dl className="m-figures">
              {university.map((s, i) => (
                <Reveal key={`${s.label}-${i}`} className="m-figure" delay={i * 90}>
                  <dt>
                    <CountUp value={s.value} />
                    <sup>{s.unit}</sup>
                  </dt>
                  <dd>{s.label}</dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>
        )}

        {/* Monumental kadr */}
        {show("vista") && (
        <figure className="m-vista">
          <img data-speed="0.1" src={home.vistaImage} alt={t["home.aerialAlt"]} />
          <figcaption>
            <span>{t["common.newCampus"]}</span>
            <b>{t["home.vista"]}</b>
          </figcaption>
        </figure>
        )}

        {/* 02 — Fakultetlar */}
        {show("fakultetlar") && (
        <section id="fakultetlar" className="m-section m-dark">
          <div className="m-wrap">
            <Reveal className="m-label">
              <span>02</span> {t["common.faculties"]}
            </Reveal>
            <Split as="h2" className="m-title">
              {rich(t["home.facultiesTitle"])}
            </Split>
            <HoverList rows={faculties.map((f) => ({ ...f, img: home.facultyImages[f.path] ?? "/img/alley.webp" }))} />
          </div>
        </section>
        )}

        {/* 03 — Yangiliklar */}
        {show("yangiliklar") && lead && (
        <section id="yangiliklar" className="m-section">
          <div className="m-wrap">
            <div className="m-head">
              <div>
                <Reveal className="m-label">
                  <span>03</span> {t["common.news"]}
                </Reveal>
                <Split as="h2" className="m-title">
                  {t["home.newsTitle"]}
                </Split>
              </div>
              <Link className="m-link" href={L("/news")}>
                {t["common.allNews"]}
              </Link>
            </div>
            <div className="m-news">
              <Reveal className="m-news__lead">
                <Link href={lead.href} data-cursor={t["home.cursorRead"]}>
                  <div className="m-img">{lead.img && <img src={lead.img} alt="" loading="lazy" />}</div>
                  <span className="m-date">{lead.date}</span>
                  <h3 lang={postLang}>{lead.title}</h3>
                  <p className="clamp" lang={postLang}>
                    {lead.lead}
                  </p>
                </Link>
              </Reveal>
              <ul className="m-news__list">
                {rest.slice(0, Math.max(0, home.newsCount - 1)).map((n, i) => (
                  <Reveal key={n.href} delay={i * 80}>
                    <li>
                      <Link href={n.href}>
                        <span className="m-date">{n.date}</span>
                        <h3 lang={postLang}>{n.title}</h3>
                      </Link>
                    </li>
                  </Reveal>
                ))}
              </ul>
            </div>
          </div>
        </section>
        )}

        {/* 04 — Yangi kampus raqamlarda */}
        {show("kampus") && (
        <section id="kampus" className="m-section m-teal">
          <div className="m-wrap">
            <Reveal className="m-label">
              <span>04</span> {t["common.newCampus"]}
            </Reveal>
            <Split as="h2" className="m-title">
              {rich(t["home.campusTitle"])}
            </Split>
            <dl className="m-figures m-figures--big">
              {stats.map((s, i) => (
                <Reveal key={`${s.label}-${i}`} className="m-figure" delay={i * 70}>
                  <dt>
                    <CountUp value={s.value} />
                    {s.unit && <small>{s.unit}</small>}
                  </dt>
                  <dd>{s.label}</dd>
                </Reveal>
              ))}
            </dl>
            <p className="m-note">{t["home.campusNote"]}</p>
          </div>
        </section>
        )}

        {/* 05 — Talabalar uchun */}
        {show("foydali") && useful.length > 0 && (
        <section id="foydali" className="m-section">
          <div className="m-wrap">
            <div className="m-head">
              <div>
                <Reveal className="m-label">
                  <span>05</span> {t["home.forStudents"]}
                </Reveal>
                <Split as="h2" className="m-title">
                  {rich(t["home.usefulTitle"])}
                </Split>
              </div>
              <Link className="m-link" href={L("/pages/student-life")}>
                {t["home.all"]}
              </Link>
            </div>
            <div className="m-cards">
              {useful.map((u, i) => (
                <Reveal key={u.href} delay={i * 90}>
                  <Link href={L(u.href)} data-cursor={t["home.cursorOpen"]}>
                    <div className="m-img m-img--tall">
                      <img src={u.img} alt="" loading="lazy" />
                    </div>
                    <h3>{pages[u.href].title}</h3>
                    <p className="clamp">{pages[u.href].lead}</p>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
        )}

        {/* Galereya */}
        {show("galereya") && gallery.length > 0 && (
        <section id="galereya" className="m-gallery">
          <div className="m-wrap">
            <Reveal className="m-label">
              <span>06</span> {t["home.gallery"]}
            </Reveal>
            <Split as="h2" className="m-title">
              {t["home.galleryTitle"]}
            </Split>
          </div>
          <HGallery items={gallery.map((g) => ({ img: g.img, title: g.title, note: g.note }))} />
        </section>
        )}

        {/* 07 — Ariza formasi */}
        {show("ariza") && (
        <section id="ariza" className="m-section">
          <div className="m-wrap">
            <Reveal className="m-label">
              <span>07</span> {t["common.admission"]}
            </Reveal>
            <Split as="h2" className="m-title">
              {rich(t["home.applyTitle"])}
            </Split>
            <div className="m-contact">
              <div className="m-form">
                <ContactForm />
              </div>
              <CampusMap />
            </div>
          </div>
        </section>
        )}

        {/* Yakuniy kadr */}
        {show("final") && (
        <section className="m-final">
          <img data-speed="0.12" src={home.finalImage} alt={t["home.blockAlt"]} loading="lazy" />
          <div className="m-final__body">
            <Reveal className="m-label m-label--light">{t["common.admissionYear"]}</Reveal>
            <Split as="h2" className="m-final__title">
              {t["home.finalTitle"]}
            </Split>
            <Reveal className="m-final__links">
              <a className="m-btn" href="#ariza">
                {t["common.apply"]}
              </a>
              <Link className="m-link m-link--light" href={L("/pages/admissions")}>
                {t["home.aboutAdmission"]}
              </Link>
            </Reveal>
          </div>
        </section>
        )}
      </div>
    </main>
  );
}
