import NewsPage, { newsPageMetadata } from "@/views/NewsPage";

export async function generateMetadata() {
  return newsPageMetadata("ru");
}

export default function Page() {
  return <NewsPage lang="ru" />;
}
