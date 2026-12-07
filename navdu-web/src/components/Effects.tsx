"use client";

import { Fragment, cloneElement, isValidElement, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fill } from "@/lib/i18n";
import { useI18n } from "./I18n";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ══════════ Preloader (Rhye: doira + hisoblagich, Tank: so'z belgisi) ══════════ */

export function Preloader() {
  const { t } = useI18n();
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let loaded = false;
    try {
      loaded = !!sessionStorage.getItem("navdu-loaded");
    } catch {
      loaded = true;
    }
    if (loaded || reduced()) {
      setGone(true);
      return;
    }
    document.documentElement.classList.add("is-loading");
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1600);
      setPct(Math.round(100 * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
      else {
        setDone(true);
        try {
          sessionStorage.setItem("navdu-loaded", "1");
        } catch {
          /* private/sandboxed mode */
        }
        document.documentElement.classList.remove("is-loading");
        setTimeout(() => setGone(true), 1100);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("is-loading");
    };
  }, []);

  if (gone) return null;
  return (
    <div className={`preloader${done ? " is-done" : ""}`} aria-hidden="true">
      <svg className="preloader__ring" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="96" pathLength={100} strokeDasharray={100} strokeDashoffset={100 - pct} />
      </svg>
      <div className="preloader__body">
        <img src="/nsu/logo.png" alt="" width={56} height={54} />
        <b>{t["brand.short"]}</b>
        <small>{t["site.name"]}</small>
        <span>{pct}</span>
      </div>
    </div>
  );
}

/* ══════════ Maxsus kursor (Ohio / Rhye) ══════════ */

export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || reduced()) return;
    document.documentElement.classList.add("has-cursor");
    let x = -100,
      y = -100,
      rx = -100,
      ry = -100,
      raf = 0,
      lastLabel = "";
    const loop = () => {
      rx += (x - rx) * 0.16;
      ry += (y - ry) * 0.16;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      if (Math.abs(x - rx) > 0.25 || Math.abs(y - ry) > 0.25) raf = requestAnimationFrame(loop);
      else raf = 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (dot.current) dot.current.style.transform = `translate3d(${x}px,${y}px,0)`;
      wake();
      const t = (e.target as HTMLElement | null)?.closest<HTMLElement>("a,button,[data-cursor],input,summary");
      const r = ring.current;
      if (!r) return;
      r.classList.toggle("is-link", !!t);
      const text = t?.dataset.cursor ?? "";
      r.classList.toggle("is-label", !!text);
      if (text !== lastLabel) {
        lastLabel = text;
        if (labelRef.current) labelRef.current.textContent = text;
      }
    };
    const down = () => ring.current?.classList.add("is-down");
    const up = () => ring.current?.classList.remove("is-down");
    const clear = () => {
      ring.current?.classList.remove("is-link", "is-label");
      if (lastLabel) {
        lastLabel = "";
        if (labelRef.current) labelRef.current.textContent = "";
      }
    };
    window.addEventListener("scroll", clear, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      document.documentElement.classList.remove("has-cursor");
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", clear);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <>
      <div ref={ring} className="cursor" aria-hidden="true">
        <span ref={labelRef} />
      </div>
      <div ref={dot} className="cursor-dot" aria-hidden="true" />
    </>
  );
}

/* ══════════ Sahifalar o'tishidagi parda ══════════ */

export function PageCurtain() {
  const pathname = usePathname();
  const [run, setRun] = useState(0);
  const prev = useRef(pathname);
  useEffect(() => {
    if (prev.current === pathname) return;
    prev.current = pathname;
    if (reduced()) return;
    setRun((n) => n + 1);
  }, [pathname]);
  if (!run) return null;
  return <div key={run} className="curtain" aria-hidden="true" />;
}

/* ══════════ Skroll bilan: progress, parallaks, tezlik ══════════ */

export function ScrollFx() {
  useEffect(() => {
    if (reduced()) return;
    const bar = document.getElementById("progress");
    const items = () => [...document.querySelectorAll<HTMLElement>("[data-speed]")];
    let list = items();
    let raf = 0;
    let last = window.scrollY;
    let v = 0;
    const tick = () => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      const delta = y - last;
      v += (Math.max(-40, Math.min(40, delta)) - v) * 0.12;
      last = y;
      document.documentElement.style.setProperty("--skew", `${(-v * 0.06).toFixed(2)}deg`);
      for (const el of list) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) continue;
        const speed = parseFloat(el.dataset.speed ?? "0");
        const c = r.top + r.height / 2 - innerHeight / 2;
        el.style.setProperty("--py", `${(-c * speed).toFixed(1)}px`);
      }
      if (Math.abs(delta) > 0.1 || Math.abs(v) > 0.05) raf = requestAnimationFrame(tick);
      else {
        v = 0;
        document.documentElement.style.setProperty("--skew", "0deg");
        raf = 0;
      }
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    wake();
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("resize", wake, { passive: true });
    const mo = new MutationObserver(() => {
      list = items();
      wake();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", wake);
      window.removeEventListener("resize", wake);
      mo.disconnect();
    };
  }, []);
  return <div id="progress" className="progress" aria-hidden="true" />;
}

/* ══════════ Sarlavha: so'zma-so'z niqobli ko'tarilish (Rhye / Tank) ══════════ */

export function Split({
  children,
  as: Tag = "h2",
  className = "",
  lang,
}: {
  children: React.ReactNode;
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  lang?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-in");
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  let n = 0;
  const walk = (node: React.ReactNode): React.ReactNode => {
    if (typeof node === "string")
      return node.split(/(\s+)/).map((w, i) =>
        /^\s+$/.test(w) || !w ? (
          w
        ) : (
          <span className="split__w" key={i}>
            <span style={{ transitionDelay: `${n++ * 60}ms` }}>{w}</span>
          </span>
        ),
      );
    if (Array.isArray(node)) return node.map((c, i) => <Fragment key={i}>{walk(c)}</Fragment>);
    if (isValidElement<{ children?: React.ReactNode }>(node))
      return cloneElement(node, undefined, walk(node.props.children));
    return node;
  };

  const T = Tag as React.ElementType;
  return (
    <T ref={ref} className={`split ${className}`} lang={lang}>
      {walk(children)}
    </T>
  );
}

/* ══════════ Marquee (Ohio / Tank) ══════════ */

export function Marquee({ items, className = "" }: { items: string[]; className?: string }) {
  const row = (
    <>
      {items.map((t, i) => (
        <span key={i}>
          {t}
          <i aria-hidden="true">✦</i>
        </span>
      ))}
    </>
  );
  return (
    <div className={`marquee ${className}`} aria-hidden="true">
      <div className="marquee__track">
        <div>{row}</div>
        <div>{row}</div>
        <div>{row}</div>
      </div>
    </div>
  );
}

/* ══════════ Fakultet qatorlari: kursor ortidan rasm (Ohio / Tank) ══════════ */

export function HoverList({
  rows,
}: {
  rows: { href: string; title: string; lead: string; img: string }[];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const pic = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(-1);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (min-width: 900px)").matches) return;
    const el = wrap.current!;
    let x = 0,
      y = 0,
      px = 0,
      py = 0,
      raf = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      x = e.clientX - r.left;
      y = e.clientY - r.top;
    };
    const loop = () => {
      px += (x - px) * 0.12;
      py += (y - py) * 0.12;
      if (pic.current) pic.current.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%) rotate(${(x - px) * 0.04}deg)`;
      raf = requestAnimationFrame(loop);
    };
    el.addEventListener("pointermove", move);
    raf = requestAnimationFrame(loop);
    return () => {
      el.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="hlist__wrap" ref={wrap}>
      <ul className="hlist" onMouseLeave={() => setCur(-1)}>
      {rows.map((r, i) => (
        <li key={r.href} onMouseEnter={() => setCur(i)} className={cur === i ? "is-on" : cur >= 0 ? "is-dim" : ""}>
          <Link href={r.href}>
            <span className="hlist__n">{String(i + 1).padStart(2, "0")}</span>
            <b>{r.title}</b>
            <small>{r.lead}</small>
            <span className="hlist__a" aria-hidden="true">
              ↗
            </span>
          </Link>
        </li>
      ))}
      </ul>
      <div ref={pic} className={`hlist__pic${cur >= 0 ? " is-on" : ""}`} aria-hidden="true">
        {rows.map((r, i) => (
          <img key={r.href} src={r.img} alt="" className={cur === i ? "is-on" : ""} />
        ))}
      </div>
    </div>
  );
}

/* ══════════ Yuqoriga qaytish ══════════ */

export function BackToTop() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="ft__top"
      onClick={() => {
        const l = (window as unknown as { __lenis?: { scrollTo: (y: number) => void } }).__lenis;
        if (l) l.scrollTo(0);
        else window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      {t["footer.top"]} <span aria-hidden="true">↑</span>
    </button>
  );
}

/* ══════════ Gorizontal galereya: strelkalar bilan ══════════ */

export function HGallery({ items }: { items: { img: string; title: string; note: string }[] }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const go = (dir: number) => {
    const el = ref.current;
    const fig = el?.querySelector("figure");
    if (!el || !fig) return;
    el.scrollBy({ left: dir * (fig.getBoundingClientRect().width + 18), behavior: "smooth" });
  };
  return (
    <>
      <div className="gallery" ref={ref} tabIndex={0} aria-label={t["gallery.label"]} data-lenis-prevent>
        {items.map((g) => (
          <figure key={g.title}>
            <img src={g.img} alt={fill(t["common.renderAlt"], { title: g.title })} loading="lazy" />
            <figcaption>
              <b>{g.title}</b>
              <span>{g.note}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="gallery-nav">
        <button type="button" aria-label={t["gallery.prev"]} onClick={() => go(-1)}>
          ←
        </button>
        <button type="button" aria-label={t["gallery.next"]} onClick={() => go(1)}>
          →
        </button>
      </div>
    </>
  );
}
