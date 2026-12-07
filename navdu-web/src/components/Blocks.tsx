import { CampusMap } from "./CampusMap";
import Link from "next/link";
import {
  Atom, Award, Baby, Book, Bookmark, BookOpen, Briefcase, Building, Bus, Calendar, Camera, ChartBar, CircleCheck,
  Clock, Compass, Cpu, Dumbbell, FileText, Flag, FlaskConical, Gift, Globe, GraduationCap, Handshake, Heart, House,
  Info, Landmark, Languages, Laptop, Layers, Leaf, Library, Lightbulb, Mail, MapPin, Medal, Megaphone, Microscope,
  Monitor, Music2, Network, Palette, PenTool, Phone, Plane, Rocket, Scale, School, Search, Settings, ShieldCheck,
  Sparkles, Sprout, Star, Stethoscope, Target, Trophy, UserCheck, Users, Utensils, Wallet, Wifi,
  type LucideIcon,
} from "lucide-react";
import type { Block } from "@/lib/content";
import { localHref, type Dict, type Lang } from "@/lib/i18n";
import { getDict } from "@/lib/cms";
import { catalog, programPath, programPdf, type CatalogItem, type Level } from "@/lib/programs";
import { safeHref } from "@/lib/safe-href";
import { ContactForm, Tabs } from "./Interactive";
import { ProgramCatalog } from "./ProgramCatalog";

// nsuz.uz CMS bloklari: har bir tur uchun alohida ko'rinish.

const ICON_MAP: Record<string, LucideIcon> = {
  atom: Atom,
  award: Award,
  baby: Baby,
  book: Book,
  bookmark: Bookmark,
  "book-open": BookOpen,
  briefcase: Briefcase,
  building: Building,
  bus: Bus,
  calendar: Calendar,
  camera: Camera,
  "chart-bar": ChartBar,
  "check-circle": CircleCheck,
  "circle-check": CircleCheck,
  clock: Clock,
  compass: Compass,
  cpu: Cpu,
  dumbbell: Dumbbell,
  "file-text": FileText,
  flag: Flag,
  flask: FlaskConical,
  "flask-conical": FlaskConical,
  gift: Gift,
  globe: Globe,
  "graduation-cap": GraduationCap,
  handshake: Handshake,
  heart: Heart,
  home: House,
  house: House,
  info: Info,
  landmark: Landmark,
  languages: Languages,
  laptop: Laptop,
  layers: Layers,
  leaf: Leaf,
  library: Library,
  lightbulb: Lightbulb,
  mail: Mail,
  "map-pin": MapPin,
  medal: Medal,
  megaphone: Megaphone,
  microscope: Microscope,
  monitor: Monitor,
  music: Music2,
  "music-2": Music2,
  network: Network,
  palette: Palette,
  "pen-tool": PenTool,
  phone: Phone,
  plane: Plane,
  rocket: Rocket,
  scale: Scale,
  school: School,
  search: Search,
  settings: Settings,
  "shield-check": ShieldCheck,
  sparkles: Sparkles,
  sprout: Sprout,
  star: Star,
  stethoscope: Stethoscope,
  target: Target,
  trophy: Trophy,
  "user-check": UserCheck,
  users: Users,
  utensils: Utensils,
  wallet: Wallet,
  wifi: Wifi,
};

function Icon({ name }: { name?: string }) {
  const k = (name ?? "").trim().toLowerCase();
  const C: LucideIcon = Object.hasOwn(ICON_MAP, k) ? ICON_MAP[k] : Sparkles;
  return <C size={22} strokeWidth={1.6} aria-hidden="true" />;
}

export function A({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const safe = safeHref(href);
  if (/^(https?:|mailto:|tel:)/i.test(safe))
    return (
      <a className={className} href={safe} target={safe.startsWith("http") ? "_blank" : undefined} rel={safe.startsWith("http") ? "noopener noreferrer" : undefined}>
        {children}
      </a>
    );
  return (
    <Link className={className} href={safe}>
      {children}
    </Link>
  );
}

const initials = (name?: string | null) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase();

function Heading({ children }: { children?: string | null }) {
  return children ? <h2 className="b-heading">{children}</h2> : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function One({ b, t, lang, catalogs }: { b: any; t: Dict; lang: Lang; catalogs: Partial<Record<Level, CatalogItem[]>> }) {
  switch (b.type) {
    case "hero":
      return (
        <section className="b-hero">
          {b.image && <img src={b.image} alt="" loading="lazy" />}
          <div className="b-hero__body">
            <h2>{b.title}</h2>
            {b.subtitle && <p>{b.subtitle}</p>}
            {b.cta && (
              <A className="btn btn--gold" href={b.cta.href}>
                {b.cta.label}
              </A>
            )}
          </div>
        </section>
      );

    case "text":
      return <div className="prose" dangerouslySetInnerHTML={{ __html: b.html }} />;

    case "stats":
      return (
        <section className="b-stats">
          <div className="b-stats__head">
            {b.eyebrow && <p className="eyebrow">{b.eyebrow}</p>}
            {b.heading && <h2>{b.heading}</h2>}
            {b.description && <p>{b.description}</p>}
          </div>
          <dl>
            {b.items.map((i: { value: string; label: string }, idx: number) => (
              <div key={`${i.label}-${idx}`}>
                <dt>{i.value}</dt>
                <dd>{i.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      );

    case "cards":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-grid" data-cols={b.columns}>
            {b.cards.map((c: { image?: string; title: string; description?: string; href?: string }, i: number) => {
              const inner = (
                <>
                  {c.image && (
                    <div className="b-card__img">
                      <img src={c.image} alt="" loading="lazy" />
                    </div>
                  )}
                  <div className="b-card__body">
                    <h3>{c.title}</h3>
                    {c.description && <p>{c.description}</p>}
                    {c.href && (
                      <span className="b-card__more" aria-hidden="true">
                        {t["blocks.more"]} →
                      </span>
                    )}
                  </div>
                </>
              );
              return c.href ? (
                <A key={i} className="b-card b-card--link" href={c.href}>
                  {inner}
                </A>
              ) : (
                <div key={i} className="b-card">
                  {inner}
                </div>
              );
            })}
          </div>
        </section>
      );

    case "cta":
      return (
        <section className="b-cta">
          <div>
            {b.heading && <h2>{b.heading}</h2>}
            {b.body && <p>{b.body}</p>}
          </div>
          <p className="links">
            {b.primary && (
              <A className="btn btn--gold" href={b.primary.href}>
                {b.primary.label}
              </A>
            )}
            {b.secondary && (
              <A className="btn btn--light" href={b.secondary.href}>
                {b.secondary.label}
              </A>
            )}
          </p>
        </section>
      );

    case "features":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-grid" data-cols="3">
            {b.items.map((f: { icon?: string; title: string; description?: string }, i: number) => (
              <div key={i} className="b-feature">
                <span className="b-icon">
                  <Icon name={f.icon} />
                </span>
                <h3>{f.title}</h3>
                {f.description && <p>{f.description}</p>}
              </div>
            ))}
          </div>
        </section>
      );

    case "steps":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <ol className="b-steps">
            {b.items.map((s: { icon?: string; title: string; description?: string }, i: number) => (
              <li key={i}>
                <span className="b-steps__n">{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  {s.description && <p>{s.description}</p>}
                </div>
                <span className="b-icon b-icon--ghost">
                  <Icon name={s.icon} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      );

    case "accordion":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-acc">
            {b.items.map((it: { q: string; html: string }, i: number) => (
              <details key={i}>
                <summary>
                  <span>{it.q}</span>
                </summary>
                <div className="prose" dangerouslySetInnerHTML={{ __html: it.html }} />
              </details>
            ))}
          </div>
        </section>
      );

    case "table":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-table" data-cols={b.headers.length || (b.rows[0]?.length ?? 0)} data-lenis-prevent-horizontal>
            <table>
              {b.headers.length > 0 && (
                <thead>
                  <tr>
                    {b.headers.map((h: string, i: number) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {b.rows.map((r: string[], i: number) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} data-label={b.headers[j]}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      );

    case "gallery":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-gallery" data-cols={b.columns}>
            {b.images.map((g: { src: string; caption?: string }, i: number) => (
              <figure key={i}>
                <img src={g.src} alt={g.caption ?? ""} loading="lazy" />
                {g.caption && <figcaption>{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      );

    case "people":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <div className="b-people" data-cols={b.columns}>
            {b.people.map(
              (
                p: { photo?: string; name: string; position?: string; email?: string; phone?: string; href?: string },
                i: number,
              ) => (
                <div key={i} className="b-person">
                  {p.photo ? (
                    <img className="b-person__photo" src={p.photo} alt={p.name} loading="lazy" />
                  ) : (
                    <span className="b-person__photo" aria-hidden="true">
                      {initials(p.name)}
                    </span>
                  )}
                  <div>
                    <h3>{p.name}</h3>
                    {p.position && <p>{p.position}</p>}
                    <ul>
                      {p.phone && (
                        <li>
                          <a href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}>{p.phone}</a>
                        </li>
                      )}
                      {p.email && (
                        <li>
                          <a href={`mailto:${p.email}`}>{p.email}</a>
                        </li>
                      )}
                      {p.href && (
                        <li>
                          <A href={p.href}>{t["blocks.more"]} →</A>
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              ),
            )}
          </div>
        </section>
      );

    case "tabs":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <Tabs tabs={b.tabs} />
        </section>
      );

    case "media":
      if (!b.src) return null;
      return (
        <figure className={`b-media${b.align === "full" ? " b-media--full" : ""}`}>
          <img src={b.src} alt={b.caption ?? ""} loading="lazy" />
          {b.caption && <figcaption>{b.caption}</figcaption>}
        </figure>
      );

    case "quote":
      return (
        <blockquote className="b-quote">
          <p>{b.quote}</p>
          {b.author && <footer>{b.author}</footer>}
        </blockquote>
      );

    case "slider":
      return (
        <div className="b-slider" tabIndex={0}>
          {b.slides.map((s: { image?: string; href?: string; title: string; subtitle?: string; cta?: string }, i: number) => (
            <div key={i} className="b-slide">
              {s.image && <img src={s.image} alt="" loading="lazy" />}
              <div>
                <h3>{s.title}</h3>
                {s.subtitle && <p>{s.subtitle}</p>}
                {s.href && s.cta && (
                  <A className="btn btn--gold" href={s.href}>
                    {s.cta}
                  </A>
                )}
              </div>
            </div>
          ))}
        </div>
      );

    case "pagelist":
      return (
        <section>
          <Heading>{b.heading}</Heading>
          <ul className="b-pages">
            {b.pages.map((p: { href: string; title: string; excerpt?: string; date?: string }, i: number) => (
              <li key={`${p.href}-${i}`}>
                <A href={p.href}>
                  <b>{p.title}</b>
                  {p.excerpt && <span>{p.excerpt}</span>}
                  {p.date && <time>{p.date}</time>}
                </A>
              </li>
            ))}
          </ul>
        </section>
      );

    case "programs-bachelor":
    case "programs-master": {
      const level: Level = b.type === "programs-master" ? "master" : "bachelor";
      return (
        <section id="yonalishlar">
          <Heading>{t[`prog.heading.${level}`]}</Heading>
          <p className="progs__lead">{t["prog.lead"]}</p>
          <ProgramCatalog
            items={(catalogs[level] ?? []).map(({ slug, ...p }) => ({
              ...p,
              href: localHref(lang, programPath(level, slug)),
              pdf: programPdf(lang, level, slug),
            }))}
          />
        </section>
      );
    }

    case "form":
      return (
        <div id="ariza" className="b-contact-map">
          <ContactForm />
          <CampusMap />
        </div>
      );

    default:
      return null;
  }
}

/** Ro'yxatdagi maydonlar admin'da bo'sh qoldirilsa ham sahifa yiqilmasin. */
const LISTS: Record<string, string[]> = {
  stats: ["items"],
  cards: ["cards"],
  features: ["items"],
  steps: ["items"],
  accordion: ["items"],
  table: ["headers", "rows"],
  gallery: ["images"],
  people: ["people"],
  tabs: ["tabs"],
  slider: ["slides"],
  pagelist: ["pages"],
};
const normalize = (b: Block): Block => {
  const keys = LISTS[b.type];
  if (!keys) return b;
  const out: Block = { ...b };
  for (const k of keys) if (!Array.isArray(out[k])) out[k] = [];
  return out;
};

export default async function Blocks({ blocks: input, lang }: { blocks: Block[]; lang: Lang }) {
  const t = await getDict(lang);
  const blocks = input.filter((b) => !b.hidden).map(normalize);
  // Dastur ro'yxati bloklari uchun katalog oldindan yuklanadi.
  const catalogs: Partial<Record<Level, CatalogItem[]>> = {};
  for (const level of ["bachelor", "master"] as const)
    if (blocks.some((b) => b.type === `programs-${level}`)) catalogs[level] = await catalog(lang, level);
  // Ketma-ket kelgan fayllar bitta ro'yxatga yig'iladi
  const out: React.ReactNode[] = [];
  let files: Block[] = [];
  const flush = (key: string) => {
    if (!files.length) return;
    out.push(
      <ul className="b-files" key={key}>
        {files.map((f, i) => (
          <li key={i}>
            <a href={safeHref(f.href as string)} target="_blank" rel="noopener noreferrer">
              <span className="b-icon">
                <Icon name="file-text" />
              </span>
              <b>{f.title as string}</b>
              <span className="b-files__get">{t["blocks.download"]} ↓</span>
            </a>
          </li>
        ))}
      </ul>,
    );
    files = [];
  };
  blocks.forEach((b, i) => {
    if (b.type === "file") return void files.push(b);
    flush(`f${i}`);
    out.push(<One key={i} b={b} t={t} lang={lang} catalogs={catalogs} />);
  });
  flush("f-end");
  return <div className="blocks">{out}</div>;
}
