import ContentPage, { contentMetadata, contentParams } from "@/views/ContentPage";

type Props = { params: Promise<{ slug: string[] }> };

// dynamicParams standart qiymatda (true): admin'da keyin qo'shilgan yo'llar so'rov paytida quriladi, noma'lumi — 404.
// Aniq `dynamicParams = true` yozilmaydi: STATIC_EXPORT=1 (output: export) buni taqiqlaydi.
export const generateStaticParams = contentParams;

export async function generateMetadata({ params }: Props) {
  return contentMetadata("en", (await params).slug);
}

export default async function Page({ params }: Props) {
  return <ContentPage lang="en" slug={(await params).slug} />;
}
