import type { Metadata, Viewport } from "next";
import { fontClass } from "@/app/fonts";
import { SmoothScroll } from "@/components/Client";
import { Cursor, PageCurtain, Preloader, ScrollFx } from "@/components/Effects";
import Footer from "@/components/Footer";
import { Header } from "@/components/Header";
import { I18nProvider } from "@/components/I18n";
import { FALLBACK_SITE_URL, getSite } from "@/lib/cms";
import type { Lang } from "@/lib/i18n";
import { openGraph } from "@/lib/seo";
import "@/app/globals.css";
import "@/app/site.css";
import "@/app/blocks.css";
import "@/app/scape.css";
import "@/app/news.css";
import "@/app/editorial.css";
import "@/app/type.css";
import "@/app/header.css";
import "@/app/pages.css";
import "@/app/footer.css";
import "@/app/article.css";
import "@/app/programs.css";

export async function documentMetadata(lang: Lang): Promise<Metadata> {
  const { t, seo } = await getSite(lang);
  let base: URL;
  try {
    base = new URL(seo.siteUrl);
  } catch {
    base = new URL(FALLBACK_SITE_URL);
  }
  return {
    metadataBase: base,
    title: {
      default: t["site.name"],
      template: `%s — ${t["brand.short"]}`,
    },
    description: t["site.description"],
    openGraph: await openGraph(lang),
  };
}

export const viewport: Viewport = {
  themeColor: "#0e3330",
};

/** JS bor bo'lsagina kirish animatsiyalari yashirin holatdan boshlanadi */
export function Head() {
  return (
    <head>
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
    </head>
  );
}

/** <body> ichidagi umumiy qobiq: sarlavha, effektlar va pastki qism. */
export async function Shell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const { t, menu, contact, headerPhotos } = await getSite(lang);
  return (
    <I18nProvider lang={lang} t={t} contact={contact}>
      <a className="skip" href="#main">
        {t["site.skip"]}
      </a>
      <Preloader />
      <Cursor />
      <PageCurtain />
      <ScrollFx />
      <SmoothScroll />
      <Header menu={menu} photos={headerPhotos} contact={contact} />
      {children}
      <Footer lang={lang} />
    </I18nProvider>
  );
}

export default function Document({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} className={fontClass(lang)} suppressHydrationWarning>
      <Head />
      <body>
        <Shell lang={lang}>{children}</Shell>
      </body>
    </html>
  );
}
