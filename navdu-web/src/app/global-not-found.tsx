// Bitta umumiy 404 sahifa (ildiz layoutlar bir nechta). Til manzildagi prefiksdan aniqlanadi.
import type { Metadata } from "next";
import { LangFallback } from "@/components/LangFallback";
import { getDict } from "@/lib/cms";
import { LANGS } from "@/lib/i18n";
import { documentMetadata, Head, Shell } from "@/views/Document";
import NotFoundView from "@/views/NotFoundView";
import { fontClass } from "./fonts";

export { viewport } from "@/views/Document";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDict("uz");
  return { ...(await documentMetadata("uz")), title: `${t["notFound.metaTitle"]} — ${t["brand.short"]}` };
}

export default async function GlobalNotFound() {
  const variants = await Promise.all(
    LANGS.map(async (lang) => {
      const t = await getDict(lang);
      return {
        lang,
        className: fontClass(lang),
        title: `${t["notFound.metaTitle"]} — ${t["brand.short"]}`,
        body: (
          <Shell lang={lang}>
            <NotFoundView lang={lang} />
          </Shell>
        ),
      };
    }),
  );
  return (
    <html lang="uz" className={fontClass("uz")} suppressHydrationWarning>
      <Head />
      <body>
        <LangFallback variants={variants} />
      </body>
    </html>
  );
}
