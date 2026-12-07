"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fill, type UiKey } from "@/lib/i18n";
import { useI18n } from "./I18n";

export type CatalogItem = {
  href: string;
  pdf: string;
  code: string;
  name: string;
  meta: string;
  field: string;
  years: number;
  fee: number | null;
  subjects: string[];
};

type Filters = { q: string; field: string; years: string; sort: string };
const EMPTY: Filters = { q: "", field: "", years: "", sort: "" };
const KEYS: Record<keyof Filters, string> = { q: "q", field: "soha", years: "yil", sort: "tartib" };

// Apostrofning har xil shakllari qidiruvga xalaqit bermasin.
const norm = (s: string) => s.toLowerCase().replace(/[‘’ʻʼ'`]/g, "").replace(/ё/g, "е");
const money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0");

/** Yo'nalishlar ro'yxati: nom, kod va fan bo'yicha qidiruv, soha va muddat filtrlari, saralash. Tanlov manzilda saqlanadi. */
export function ProgramCatalog({ items }: { items: CatalogItem[] }) {
  const { t } = useI18n();
  const [f, setF] = useState(EMPTY);

  const index = useMemo(
    () => items.map((i) => ({ i, title: norm(`${i.name} ${i.code}`), subjects: i.subjects.map((s) => [s, norm(s)]) })),
    [items],
  );

  // Ulashilgan havoladagi filtrlar.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const read = { ...EMPTY };
    for (const k of Object.keys(KEYS) as (keyof Filters)[]) read[k] = p.get(KEYS[k]) ?? "";
    if (Object.values(read).some(Boolean)) setF(read);
  }, []);

  const set = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setF(next);
    const url = new URL(window.location.href);
    for (const k of Object.keys(KEYS) as (keyof Filters)[]) {
      if (next[k]) url.searchParams.set(KEYS[k], next[k]);
      else url.searchParams.delete(KEYS[k]);
    }
    window.history.replaceState(null, "", url);
  };

  // Har bir so'z nom, kod yoki fanlar ichidan topilishi kerak.
  const words = norm(f.q).split(/\s+/).filter(Boolean);
  const matched = index.flatMap(({ i, title, subjects }) => {
    const rest = words.filter((w) => !title.includes(w));
    if (!rest.every((w) => subjects.some(([, s]) => s.includes(w)))) return [];
    const hits = rest.length ? subjects.filter(([, s]) => rest.some((w) => s.includes(w))).map(([s]) => s) : [];
    return [{ ...i, hits: hits.slice(0, 3), inTitle: !rest.length }];
  });
  const byField = (i: CatalogItem) => !f.field || i.field === f.field;
  const byYears = (i: CatalogItem) => !f.years || String(i.years) === f.years;
  const found = matched.filter((i) => byField(i) && byYears(i));
  found.sort((a, b) => {
    if (f.sort === "name") return a.name.localeCompare(b.name);
    if (f.sort === "cheap" || f.sort === "costly") {
      // To'lovi ko'rsatilmaganlar har doim oxirida.
      if (a.fee === null || b.fee === null) return Number(a.fee === null) - Number(b.fee === null);
      return f.sort === "cheap" ? a.fee - b.fee : b.fee - a.fee;
    }
    return Number(b.inTitle) - Number(a.inTitle);
  });

  // Tugmalar yonidagi son qolgan filtrlarga qarab hisoblanadi.
  const group = (key: "field" | "years", label: string, name: (v: string) => string, other: (i: CatalogItem) => boolean) => {
    const values = [...new Set(items.map((i) => String(i[key])))].filter((v) => v !== "0").sort();
    if (values.length < 2) return null;
    return (
      <div className="progs__group" role="group" aria-label={label}>
        <span>{label}</span>
        {values.map((v) => {
          const n = matched.filter((i) => other(i) && String(i[key]) === v).length;
          const on = f[key] === v;
          return (
            <button key={v} type="button" aria-pressed={on} disabled={!n && !on} onClick={() => set({ [key]: on ? "" : v })}>
              {name(v)} <small>{n}</small>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="progs">
      <div className="progs__tools">
        <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={t["prog.search"]} aria-label={t["prog.search"]} />
        <select value={f.sort} onChange={(e) => set({ sort: e.target.value })} aria-label={t["prog.sort"]}>
          <option value="">{t["prog.sort"]}</option>
          <option value="name">{t["prog.sort.name"]}</option>
          <option value="cheap">{t["prog.sort.cheap"]}</option>
          <option value="costly">{t["prog.sort.costly"]}</option>
        </select>
      </div>
      {group("field", t["prog.field"], (v) => t[`prog.field.${v}` as UiKey], byYears)}
      {group("years", t["prog.years"], (v) => fill(t["prog.yearsN"], { n: v }), byField)}
      <div className="progs__status">
        <span aria-live="polite">{fill(t["prog.count"], { n: found.length })}</span>
        {Object.values(f).some(Boolean) && (
          <button type="button" onClick={() => set(EMPTY)}>
            {t["prog.reset"]}
          </button>
        )}
      </div>
      <ul className="progs__list">
        {found.map((i) => (
          <li key={i.href}>
            <Link className="progs__link" href={i.href}>
              <span className="progs__code">{i.code}</span>
              <b>{i.name}</b>
              <span className="progs__meta">
                {i.meta}
                {i.fee !== null && <span>{fill(t["prog.fee"], { n: money(i.fee) })}</span>}
              </span>
              {i.hits.length > 0 && (
                <span className="progs__hits">
                  {t["prog.subjects"]}: {i.hits.join("; ")}
                </span>
              )}
            </Link>
            <a className="progs__pdf" href={i.pdf} target="_blank" rel="noopener" aria-label={`PDF: ${i.name}`}>
              PDF
            </a>
          </li>
        ))}
      </ul>
      {!found.length && <p className="progs__empty">{t["prog.empty"]}</p>}
    </div>
  );
}
