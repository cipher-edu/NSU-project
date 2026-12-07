import Link from "next/link";
import { BackToTop } from "@/components/Effects";
import { rich } from "@/components/rich";
import { getSite } from "@/lib/cms";
import { localHref, type Lang } from "@/lib/i18n";
import { safeHref } from "@/lib/safe-href";

export default async function Footer({ lang }: { lang: Lang }) {
  const { t, menu, contact: CONTACT } = await getSite(lang);
  const L = (href: string) => localHref(lang, href);
  const sections = menu.filter((m) => m.href && !m.external);
  return (
    <footer className="ft">
      {/* Yuqori qism: kampus manzarasi ustida chaqiriq */}
      <div className="ft__hero">
        <img className="ft__bg" data-speed="0.08" src="/img/scene/night.webp" alt="" loading="lazy" />
        <div className="ft__cta">
          <div>
            <p className="ft__eyebrow">{t["common.admissionYear"]}</p>
            <h2 className="ft__title">
              {rich(t["footer.title"])}
            </h2>
            <a className="ft__mail" href={`mailto:${CONTACT.admission}`}>
              {CONTACT.admission}
            </a>
          </div>
          <a className="ft__round" href={safeHref(L(CONTACT.apply))} data-cursor={t["footer.cursorStart"]}>
            <span>{rich(t["footer.apply"])}</span>
            <i aria-hidden="true">→</i>
          </a>
        </div>
      </div>

      <div className="ft__body">
        <div className="ft__brand">
          <Link href={L("/")} className="ft__logo" aria-label={t["common.home"]}>
            <img src="/nsu/logo.png" alt="" width={52} height={50} />
            <span>
              {t["footer.logo"].split(/<br\s*\/?>/).map((line) => (
                <b key={line}>{line}</b>
              ))}
            </span>
          </Link>
          <p>{t["footer.motto"]}</p>
          <address>{t["site.address"]}</address>
        </div>

        <nav aria-label={t["footer.sections"]}>
          <h3>{t["footer.sections"]}</h3>
          <ul>
            {sections.map((m) => (
              <li key={m.label}>
                <Link href={m.href!}>{m.label}</Link>
              </li>
            ))}
            <li>
              <Link href={L("/faculties")}>{t["common.faculties"]}</Link>
            </li>
            <li>
              <Link href={L("/news")}>{t["common.news"]}</Link>
            </li>
          </ul>
        </nav>

        <div>
          <h3>{t["footer.contact"]}</h3>
          <ul>
            <li>
              <a href={`tel:${CONTACT.tel}`}>{CONTACT.phone}</a>
            </li>
            <li>
              <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            </li>
            <li>
              <a href={`mailto:${CONTACT.admission}`}>{CONTACT.admission}</a>
            </li>
          </ul>
        </div>

        <div>
          <h3>{t["footer.socials"]}</h3>
          <ul>
            {CONTACT.socials.map((s) => (
              <li key={s.href}>
                <a href={safeHref(s.href)} target="_blank" rel="noopener noreferrer">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3>{t["footer.newsChannels"]}</h3>
          <ul>
            {CONTACT.newsChannels.map((c) => (
              <li key={c.url}>
                <a href={safeHref(c.url)} target="_blank" rel="noopener noreferrer">
                  {c.handle ? `@${c.handle}` : c.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="ft__mark" aria-hidden="true">
        {t["brand.short"]}
      </div>

      <div className="ft__legal">
        <p>{t["footer.rights"]}</p>
        <BackToTop />
      </div>
    </footer>
  );
}
