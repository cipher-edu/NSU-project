import NewsPage, { newsPageMetadata } from "@/views/NewsPage";

export async function generateMetadata() {
  return newsPageMetadata("uz");
}

export default function Page() {
  return <NewsPage lang="uz" />;
}
