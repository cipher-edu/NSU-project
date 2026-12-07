"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Button, EmptyState } from "@/components/admin/_temp-ui";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // Next production'da server xatosi matnini yashiradi; AuthError(FORBIDDEN) nomi bo'yicha aniqlaymiz.
  const forbidden = /ruxsat/i.test(error.message) || error.name === "AuthError";
  return forbidden ? (
    <EmptyState title="Ruxsat yo'q" description="Bu bo'limni ko'rish uchun huquqingiz yetarli emas. Kerak bo'lsa, administratorga murojaat qiling." action={<Link href="/" className="text-[13px] text-[var(--mk-link)] underline">Bosh sahifaga</Link>} />
  ) : (
    <EmptyState
      title="Sahifani yuklab bo'lmadi"
      description={error.digest ? `Xato kodi: ${error.digest}` : "Kutilmagan xato yuz berdi."}
      action={<Button onClick={reset}>Qayta urinish</Button>}
    />
  );
}
