import type { MetadataRoute } from "next";
import { getSite } from "@/lib/cms";

export const dynamic = "force-static";
export const revalidate = 300;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { seo } = await getSite("uz");
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${seo.siteUrl}/sitemap.xml` };
}
