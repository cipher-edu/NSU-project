"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Eye, Images, Play, Search, Send, Share2, X } from "lucide-react";
import { fill } from "@/lib/i18n";
import type { NewsCardData } from "@/lib/news";
import { useI18n } from "./I18n";

// Postlar tarjima qilinmaydi: boshqa tildagi sahifada ular o'zbekcha deb belgilanadi.
const postLang = (lang: string) => (lang === "uz" ? undefined : "uz");

function Meta({ n }: { n: NewsCardData }) {
  const { t } = useI18n();
  return (
    <p className="ncard__meta">
      <span>
        <CalendarDays size={14} aria-hidden="true" /> {n.dateLabel}
      </span>
      <span>
        <Clock size={14} aria-hidden="true" /> {fill(t["news.minutes"], { n: n.minutes })}
      </span>
      <span>
        <Send size={14} aria-hidden="true" /> {n.channelHandle ? `@${n.channelHandle}` : t["brand.short"]}
      </span>
    </p>
  );
}

function Cover({ n }: { n: NewsCardData }) {
  const { t } = useI18n();
  return (
    <div className={`ncard__img${n.img ? "" : " is-empty"}`}>
      {n.img ? <img src={n.img} alt="" loading="lazy" /> : <span aria-hidden="true">{t["brand.short"]}</span>}
      {n.video && (
        <i className="ncard__play" aria-label={t["news.video"]}>
          <Play size={18} fill="currentColor" aria-hidden="true" />
        </i>
      )}
      {n.photos > 1 && (
        <i className="ncard__count">
          <Images size={13} aria-hidden="true" /> {n.photos}
        </i>
      )}
    </div>
  );
}

export function NewsCard({ n }: { n: NewsCardData }) {
  const { lang, t } = useI18n();
  return (
    <Link href={n.href} className="ncard">
      <Cover n={n} />
      <span className="npill ncard__tag">{n.tag}</span>
      <div className="ncard__body">
        <Meta n={n} />
        <h3 lang={postLang(lang)}>{n.title}</h3>
        {n.lead && <p lang={postLang(lang)}>{n.lead}</p>}
      </div>
      <div className="ncard__foot">
        <span>
          <Eye size={15} aria-hidden="true" /> {n.views || "—"}
        </span>
        <b>
          {t["news.read"]} <ArrowRight size={15} aria-hidden="true" />
        </b>
      </div>
    </Link>
  );
}

const PAGE = 9;

/** Yangiliklar ro'yxati: qidiruv, ruknlar, asosiy yangilik va kartalar to'ri. */
export function NewsBrowser({
  items,
  tags,
  channels,
}: {
  items: NewsCardData[];
  tags: string[];
  channels: { code: string; handle: string }[];
}) {
  const { lang, t } = useI18n();
  const [ch, setCh] = useState("");
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [shown, setShown] = useState(PAGE);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((n) => (!ch || n.channel === ch) && (!tag || n.tag === tag) && (!s || (n.title + " " + n.lead).toLowerCase().includes(s)));
  }, [items, q, tag, ch]);

  useEffect(() => setShown(PAGE), [q, tag, ch]);

  const plain = !q.trim() && !tag && !ch;
  const lead = plain ? list[0] : null;
  const rest = lead ? list.slice(1) : list;

  return (
    <>
      <div className="nchips nchans" role="group" aria-label={t["news.channels"]}>
        {[{ code: "", handle: t["news.allChannels"] }, ...channels].map((c) => (
          <button key={c.code} type="button" className={c.code === ch ? "is-active" : ""} aria-pressed={c.code === ch} onClick={() => setCh(c.code)}>
            {c.code ? `@${c.handle}` : c.handle}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite" role="status">
        {fill(t["news.found"], { n: list.length })}
      </p>
      <div className="nbar">
        <div className="nchips" role="group" aria-label={t["news.topics"]}>
          {["", ...tags].map((v) => (
            <button key={v} type="button" className={v === tag ? "is-active" : ""} aria-pressed={v === tag} onClick={() => setTag(v)}>
              {v || t["news.all"]}
            </button>
          ))}
        </div>
        <label className="nsearch">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t["news.searchPlaceholder"]} aria-label={t["news.search"]} />
        </label>
      </div>

      {lead && (
        <Link href={lead.href} className="nlead">
          <Cover n={lead} />
          <span className="npill npill--gold nlead__badge">{t["news.lead.badge"]}</span>
          <div className="nlead__body">
            <div className="nlead__top">
              <span className="npill">{lead.tag}</span>
              <Meta n={lead} />
            </div>
            <h2 lang={postLang(lang)}>{lead.title}</h2>
            {lead.lead && <p lang={postLang(lang)}>{lead.lead}</p>}
            <span className="btn btn--solid">
              {t["news.readMore"]} <ArrowRight size={16} aria-hidden="true" />
            </span>
          </div>
        </Link>
      )}

      {rest.length > 0 ? (
        <div className="ngrid">
          {rest.slice(0, shown).map((n) => (
            <NewsCard key={n.id} n={n} />
          ))}
        </div>
      ) : (
        !lead && <p className="nempty">{t["news.empty"]}</p>
      )}

      {rest.length > shown && (
        <p className="nmore">
          <button type="button" className="btn" onClick={() => setShown((s) => s + PAGE)}>
            {fill(t["news.showMore"], { n: rest.length - shown })}
          </button>
        </p>
      )}
    </>
  );
}

/** Yangilik rasmlari: mozaika + to'liq ekranli ko'rish. */
export function NewsGallery({ images, title }: { images: string[]; title: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(-1);
  const step = useCallback((d: number) => setOpen((i) => (i + d + images.length) % images.length), [images.length]);

  useEffect(() => {
    if (open < 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(-1);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open, step]);

  return (
    <>
      <div className={`ngal ngal--${Math.min(images.length, 4)}`}>
        {images.map((src, i) => (
          <button key={src} type="button" onClick={() => setOpen(i)} aria-label={fill(t["news.zoom"], { n: i + 1 })}>
            <img src={src} alt={fill(t["news.photoAlt"], { title, n: i + 1 })} loading="lazy" />
          </button>
        ))}
      </div>
      {open >= 0 && (
        <div className="nbox" role="dialog" aria-modal="true" aria-label={t["news.photo"]} data-lenis-prevent onClick={() => setOpen(-1)}>
          <img src={images[open]} alt={fill(t["news.photoAlt"], { title, n: open + 1 })} onClick={(e) => e.stopPropagation()} />
          <button type="button" className="nbox__x" aria-label={t["header.close"]} onClick={() => setOpen(-1)}>
            <X size={22} />
          </button>
          {images.length > 1 && (
            <>
              <button type="button" className="nbox__nav nbox__nav--prev" aria-label={t["news.prev"]} onClick={(e) => (e.stopPropagation(), step(-1))}>
                <ChevronLeft size={26} />
              </button>
              <button type="button" className="nbox__nav nbox__nav--next" aria-label={t["news.next"]} onClick={(e) => (e.stopPropagation(), step(1))}>
                <ChevronRight size={26} />
              </button>
              <span className="nbox__n">
                {open + 1} / {images.length}
              </span>
            </>
          )}
        </div>
      )}
    </>
  );
}

export function ShareButton({ title }: { title: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }
    } catch {
      /* foydalanuvchi bekor qildi */
    }
  };
  return (
    <button type="button" className="btn nshare" onClick={share}>
      {done ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
      {t[done ? "news.copied" : "news.share"]}
    </button>
  );
}
