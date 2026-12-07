import NewsArticlePage, { articleMetadata, newsParams } from "@/views/NewsArticlePage";

type Props = { params: Promise<{ id: string }> };

// dynamicParams standart qiymatda (true): admin'da keyin qo'shilgan yo'llar so'rov paytida quriladi, noma'lumi — 404.
// Aniq `dynamicParams = true` yozilmaydi: STATIC_EXPORT=1 (output: export) buni taqiqlaydi.
export const generateStaticParams = newsParams;

export async function generateMetadata({ params }: Props) {
  return articleMetadata("ru", (await params).id);
}

export default async function Page({ params }: Props) {
  return <NewsArticlePage lang="ru" id={(await params).id} />;
}
