"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";
import { barePath, fill } from "@/lib/i18n";
import { safeHref } from "@/lib/safe-href";
import type { Contact, MenuItem } from "@/lib/site";
import { LangSwitch, useI18n } from "./I18n";

type LenisWindow = { __lenis?: Lenis };

function Item({
  item,
  className,
  children,
  onGo,
  current,
}: {
  item: MenuItem;
  className?: string;
  children?: React.ReactNode;
  onGo?: () => void;
  current?: boolean;
}) {
  const body = children ?? item.label;
  if (!item.href) return <span className={className}>{body}</span>;
  const href = safeHref(item.href);
  if (item.external || /^(https?:|mailto:|tel:)/i.test(href))
    return (
      <a className={className} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noopener noreferrer" : undefined} onClick={onGo}>
        {body}
      </a>
    );
  return (
    <Link className={className} href={href} onClick={onGo} aria-current={current ? "page" : undefined}>
      {body}
    </Link>
  );
}

const isHover = () => window.matchMedia("(hover: hover) and (min-width: 961px)").matches;

/**
 * Sarlavha va to'liq ekranli menyu.
 * Chapda raqamlangan bo'limlar → o'rtada ikkinchi daraja → o'ngda uchinchi daraja yoki surat.
 * Tor ekranda — ikki bosqichli akkordeon.
 */
export function Header({ menu, photos, contact }: { menu: MenuItem[]; photos: string[]; contact: Contact }) {
  const CONTACT = contact;
  // Bo'limlar suratlari menyu tartibida (admin: header.photos).
  const PHOTOS = photos.length ? photos : [""];
  const { t, L } = useI18n();
  const pathname = usePathname();
  const [solid, setSolid] = useState(barePath(pathname) !== "/");
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState(0);
  const [sub, setSub] = useState(-1);
  const toggleRef = useRef<HTMLButtonElement>(null);

  const items = menu.filter((m) => !m.external);
  const apply = menu.find((m) => m.external);

  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const close = () => setOpen(false);
  const pickTop = (i: number) => {
    setCur(i);
    setSub(-1);
  };
  // Sichqoncha ro'yxat bo'ylab o'tib ketganda bo'limlar miltillamasligi uchun kichik kechikish.
  const hoverTop = (i: number) => {
    if (!isHover()) return;
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => pickTop(i), 70);
  };
  const cancelHover = () => clearTimeout(hoverTimer.current);

  useEffect(() => {
    setOpen(false);
    const onScroll = () => {
      const portal = document.getElementById("portal");
      setSolid(!portal || portal.getBoundingClientRect().top < 80);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  // Menyu ochilganda joriy sahifaning bo'limi tanlanadi.
  useEffect(() => {
    if (!open) return;
    const at = items.findIndex((it) => isActive(it));
    if (!isHover()) {
      // Tor ekranda barcha bo'limlar ko'rinib turishi uchun menyu yig'iq ochiladi.
      setCur(-1);
      setSub(-1);
    } else if (at >= 0) {
      setCur(at);
      setSub(
        items[at].children.findIndex((c) => c.children.length > 0 && isActive(c)),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const lenis = (window as unknown as LenisWindow).__lenis;
    document.documentElement.classList.toggle("is-locked", open);
    document.querySelectorAll("main, footer").forEach((el) => el.toggleAttribute("inert", open));
    if (open) lenis?.stop();
    else lenis?.start();
  }, [open]);

  const isExact = (item: MenuItem) => !!item.href && !item.external && pathname === item.href;
  function isActive(item: MenuItem): boolean {
    return (
      (!!item.href && !item.external && (pathname === item.href || pathname.startsWith(item.href + "/"))) ||
      item.children.some(isActive)
    );
  }

  const current = items[cur];
  const kids = current?.children ?? [];
  const subItem = sub >= 0 ? kids[sub] : null;

  return (
    <header className={`hd${solid ? " is-solid" : ""}${open ? " is-open" : ""}`}>
      <div className="hd__bar">
        <Link className="brand" href={L("/")} aria-label={t["header.brandLabel"]} onClick={close}>
          <img src="/nsu/logo.png" alt="" width={40} height={38} />
          <span>
            <b>{t["brand.short"]}</b>
            <small>{t["site.name"]}</small>
          </span>
        </Link>
        <div className="hd__right">
          <LangSwitch className="hd__lang" />
          {apply?.href && (
            <a className="hd__apply" href={apply.href}>
              {apply.label}
            </a>
          )}
          <button
            ref={toggleRef}
            className="hd__toggle"
            type="button"
            aria-label={t[open ? "header.menuClose" : "header.menuOpen"]}
            aria-expanded={open}
            aria-controls="menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="hd__label">
              <span>{t["header.menu"]}</span>
              <span aria-hidden="true">{t["header.close"]}</span>
            </span>
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id="menu" className="menu" inert={!open} aria-hidden={!open}>
        <div className="menu__inner" data-lenis-prevent>
          {apply?.href && (
            <a className="menu__apply" href={apply.href} onClick={close}>
              {apply.label} <span aria-hidden="true">→</span>
            </a>
          )}
          {/* 1-daraja */}
          <ol className="menu__list">
            {items.map((item, i) => {
              const has = item.children.length > 0;
              const on = i === cur;
              const label = (
                <>
                  <span className="menu__n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="menu__t">
                    <span style={{ transitionDelay: `${0.18 + i * 0.05}s` }}>
                      {item.label}
                      {has && <sup className="menu__c">{item.children.length}</sup>}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={item.label} className={`${on ? "is-cur" : ""}${isActive(item) ? " is-active" : ""}`}>
                  {has ? (
                    // Ichki sahifasi bor bo'lim: bosilganda sahifaga o'tmaydi, ichki menyusi ochiladi.
                    <button
                      type="button"
                      className="menu__row"
                      aria-expanded={on}
                      onClick={() => (on && !isHover() ? setCur(-1) : pickTop(i))}
                      onMouseEnter={() => hoverTop(i)}
                      onMouseLeave={cancelHover}
                      onFocus={() => isHover() && pickTop(i)}
                    >
                      {label}
                      <span className="menu__more" aria-hidden="true">
                        <span />
                      </span>
                    </button>
                  ) : (
                    <Item item={item} className="menu__row" onGo={close}>
                      {label}
                    </Item>
                  )}

                  {/* Tor ekran: ikki bosqichli akkordeon */}
                  {has && on && (
                    <div className="menu__acc">
                      {item.href && (
                        <Item item={item} className="menu__all" onGo={close}>
                          {t["header.overview"]} <span aria-hidden="true">→</span>
                        </Item>
                      )}
                      <ul className="menu__tree">
                        {item.children.map((c, ci) => (
                          <li key={c.label + c.href}>
                            <div className="menu__tr">
                              <Item item={c} onGo={close} current={isExact(c)} />
                              {c.children.length > 0 && (
                                <button
                                  type="button"
                                  className="menu__plus"
                                  aria-expanded={sub === ci}
                                  aria-label={fill(t["header.subpages"], { label: c.label })}
                                  onClick={() => setSub(sub === ci ? -1 : ci)}
                                >
                                  <span aria-hidden="true" />
                                </button>
                              )}
                            </div>
                            {c.children.length > 0 && sub === ci && (
                              <ul className="menu__leaf">
                                {c.children.map((g) => (
                                  <li key={g.label + g.href}>
                                    <Item item={g} onGo={close} current={isExact(g)} />
                                    {g.children.length > 0 && (
                                      <ul className="menu__leaf menu__leaf--deep">
                                        {g.children.map((d) => (
                                          <li key={d.label + d.href}>
                                            <Item item={d} onGo={close} current={isExact(d)} />
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {/* 2-daraja (katta ekran) */}
          <div className="menu__mid" key={`mid-${cur}`}>
            {current && kids.length > 0 && (
              <>
                <p className="menu__eyebrow">{current.label}</p>
                {current.href && (
                  <Item item={current} className="menu__all" onGo={close}>
                    {t["header.overview"]} <span aria-hidden="true">→</span>
                  </Item>
                )}
                <ul className="menu__kids">
                  {kids.map((c, ci) => {
                    const has = c.children.length > 0;
                    return (
                      <li
                        key={c.label + c.href}
                        className={`${ci === sub ? "is-sub" : ""}${isActive(c) ? " is-active" : ""}`}
                        style={{ "--i": ci } as React.CSSProperties}
                        onMouseEnter={() => isHover() && setSub(has ? ci : -1)}
                      >
                        <Item item={c} className="menu__kid" onGo={close} current={isExact(c)}>
                          <span>{c.label}</span>
                          {has ? <em>{c.children.length}</em> : <b aria-hidden="true">→</b>}
                        </Item>
                        {has && (
                          <button
                            type="button"
                            className="menu__peek"
                            aria-label={fill(t["header.showSubpages"], { label: c.label })}
                            aria-pressed={ci === sub}
                            onClick={() => setSub(ci === sub ? -1 : ci)}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>

          {/* 3-daraja yoki surat (katta ekran) */}
          <div className="menu__end">
            {subItem ? (
              <div className="menu__leafwrap" key={`leaf-${cur}-${sub}`}>
                <p className="menu__eyebrow">{subItem.label}</p>
                {subItem.href && (
                  <Item item={subItem} className="menu__all" onGo={close}>
                    {t["header.openPage"]} <span aria-hidden="true">→</span>
                  </Item>
                )}
                <ul className="menu__leaves">
                  {subItem.children.map((g) => (
                    <li key={g.label + g.href}>
                      <Item item={g} onGo={close} current={isExact(g)}>
                        <span>{g.label}</span>
                        <b aria-hidden="true">→</b>
                      </Item>
                      {g.children.length > 0 && (
                        <ul className="menu__subleaves">
                          {g.children.map((d) => (
                            <li key={d.label + d.href}>
                              <Item item={d} onGo={close} current={isExact(d)}>
                                <span>{d.label}</span>
                                <b aria-hidden="true">→</b>
                              </Item>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              current &&
              kids.length > 0 && (
                <figure className="menu__photo" key={`ph-${cur}`}>
                  <img src={PHOTOS[cur % PHOTOS.length]} alt="" />
                  <figcaption>
                    <b>{current.label}</b>
                    {current.desc && <span>{current.desc}</span>}
                  </figcaption>
                </figure>
              )
            )}
          </div>
        </div>

        <div className="menu__foot">
          <div>
            <a href={`tel:${CONTACT.tel}`}>{CONTACT.phone}</a>
            <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
            <span>{t["site.address"]}</span>
          </div>
          <LangSwitch className="menu__lang" />
          <div>
            {CONTACT.socials.map((s) => (
              <a key={s.href} href={safeHref(s.href)} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            ))}
            {CONTACT.newsChannels.map((c) => (
              <a key={c.url} href={safeHref(c.url)} target="_blank" rel="noopener noreferrer">
                {c.handle ? `@${c.handle}` : c.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
