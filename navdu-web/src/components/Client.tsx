"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { useI18n } from "./I18n";

type LenisWindow = { __lenis?: Lenis };

/** Silliq scroll. Harakatni kamaytirish yoqilgan bo'lsa ishlamaydi. */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.11, anchors: true });
    (window as unknown as LenisWindow).__lenis = lenis;
    let raf = 0;
    const loop = (t: number) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
      delete (window as unknown as LenisWindow).__lenis;
    };
  }, []);
  return null;
}

/* ══════════ Yordamchi komponentlar ══════════ */

/** Ko'rinish maydoniga kirganda paydo bo'ladigan blok. */
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-in");
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

// O'zbek va rus tillarida mingliklar bo'sh joy bilan, inglizchada vergul bilan ajratiladi.
const formatter = (lang: string) => (n: number) =>
  Math.round(n).toLocaleString(lang === "en" ? "en-US" : "ru-RU").replace(/ /g, " ");

/** Ko'ringanda sanaladigan raqam. */
export function CountUp({ value }: { value: number }) {
  const { lang } = useI18n();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fmt = formatter(lang);
    el.textContent = "0";
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const tick = (t: number) => {
          const k = Math.min(1, (t - t0) / 1400);
          el.textContent = fmt(value * (1 - Math.pow(1 - k, 4)));
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, lang]);
  return <span ref={ref}>{formatter(lang)(value)}</span>;
}
