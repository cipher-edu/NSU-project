"use client";

import { Fragment, useEffect, useState } from "react";

type Variant = { lang: string; className: string; title: string; body: React.ReactNode };

/** 404: server o'zbekcha ko'rinishni beradi, brauzer /ru yoki /en manzilida mos tilga o'tkazadi. */
export function LangFallback({ variants }: { variants: Variant[] }) {
  const [lang, setLang] = useState("uz");
  useEffect(() => {
    const found = location.pathname.match(/^\/(ru|en)(?=\/|$)/)?.[1];
    const v = variants.find((x) => x.lang === found);
    if (!v) return;
    setLang(v.lang);
    const html = document.documentElement;
    html.lang = v.lang;
    v.className.split(" ").forEach((c) => html.classList.add(c));
    variants[0].className.split(" ").forEach((c) => v.className.includes(c) || html.classList.remove(c));
    document.title = v.title;
  }, [variants]);
  return <Fragment key={lang}>{variants.find((v) => v.lang === lang)!.body}</Fragment>;
}
