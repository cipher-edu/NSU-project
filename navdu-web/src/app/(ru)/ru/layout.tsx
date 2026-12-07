// /ru sahifalari. Aniq papka: `[lang]` bo‘lsa, o‘zbekcha manzillar bilan to‘qnashib, qayta yo‘naltirish aylanasi chiqadi.
import Document, { documentMetadata } from "@/views/Document";

export { viewport } from "@/views/Document";

// Kontent admin API'dan: sahifalar 5 daqiqada (yoki /api/revalidate chaqirilganda) qayta quriladi.
export const revalidate = 300;

export async function generateMetadata() {
  return documentMetadata("ru");
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <Document lang="ru">{children}</Document>;
}
