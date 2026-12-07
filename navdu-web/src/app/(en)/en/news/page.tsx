import NewsPage, { newsPageMetadata } from "@/views/NewsPage";

export async function generateMetadata() {
  return newsPageMetadata("en");
}

export default function Page() {
  return <NewsPage lang="en" />;
}
