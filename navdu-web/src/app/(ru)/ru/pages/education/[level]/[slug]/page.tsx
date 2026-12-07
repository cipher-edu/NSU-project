import { programParams } from "@/lib/programs";
import ProgramPage, { programMetadata } from "@/views/ProgramPage";

type Props = { params: Promise<{ level: string; slug: string }> };

// dynamicParams standart qiymatda (true): admin'da keyin qo'shilgan yo'llar so'rov paytida quriladi, noma'lumi — 404.
// Aniq `dynamicParams = true` yozilmaydi: STATIC_EXPORT=1 (output: export) buni taqiqlaydi.
export const generateStaticParams = programParams;

export async function generateMetadata({ params }: Props) {
  return programMetadata("ru", await params);
}

export default async function Page({ params }: Props) {
  return <ProgramPage lang="ru" {...(await params)} />;
}
