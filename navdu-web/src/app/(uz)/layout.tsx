// O'zbekcha sahifalar eski manzillarda (prefikssiz) qoladi.
import Document, { documentMetadata } from "@/views/Document";

export { viewport } from "@/views/Document";

// Kontent admin API'dan: sahifalar 5 daqiqada (yoki /api/revalidate chaqirilganda) qayta quriladi.
export const revalidate = 300;
export async function generateMetadata() {
  return documentMetadata("uz");
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <Document lang="uz">{children}</Document>;
}
