"use client";

import { createContext, useContext, useMemo } from "react";
import { usePathname } from "next/navigation";
import { Globe } from "lucide-react";
import { barePath, LANGS, localHref, withLang, type Dict, type Lang } from "@/lib/i18n";
import type { Contact } from "@/lib/site";

const Ctx = createContext<{ lang: Lang; t: Dict; contact: Contact } | null>(null);

/** Lug'at va aloqa ma'lumotlari serverdan (admin API yoki zaxira JSON) props orqali keladi. */
export function I18nProvider({ lang, t, contact, children }: { lang: Lang; t: Dict; contact: Contact; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t, contact }), [lang, t, contact]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Brauzer komponentlari uchun: joriy til, lug'at va havolani tilga moslash. */
export function useI18n() {
  const { lang, t, contact } = useContext(Ctx)!;
  return { lang, t, contact, L: (href: string) => localHref(lang, href) };
}

// Til nomlari har doim o'z tilida yoziladi, shuning uchun lug'atga kirmaydi.
const NAMES: Record<Lang, string> = { uz: "O‘zbekcha", ru: "Русский", en: "English" };

/** Til almashtirgich: joriy sahifa saqlanadi. Boshqa tilga o'tishda sahifa to'liq yuklanadi. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, t } = useI18n();
  const path = barePath(usePathname());
  return (
    <div className={`lang ${className}`} role="group" aria-label={t["lang.label"]}>
      <Globe className="lang__icon" size={16} strokeWidth={1.4} aria-hidden="true" />
      {LANGS.map((l) => (
        <a
          key={l}
          href={withLang(l, path)}
          hrefLang={l}
          lang={l}
          aria-label={`${l.toUpperCase()} — ${NAMES[l]}`}
          title={NAMES[l]}
          aria-current={l === lang ? "true" : undefined}
        >
          <span>{l.toUpperCase()}</span>
        </a>
      ))}
    </div>
  );
}
