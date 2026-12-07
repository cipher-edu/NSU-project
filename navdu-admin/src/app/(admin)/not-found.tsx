import Link from "next/link";
import { EmptyState } from "@/components/admin/_temp-ui";

export default function NotFound() {
  return <EmptyState title="Topilmadi" description="Yozuv o'chirilgan yoki sizga ko'rinmaydi." action={<Link href="/" className="text-[13px] text-[var(--mk-link)] underline">Bosh sahifaga</Link>} />;
}
