"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/admin/_temp-ui";

/** Server xatosi: xabar + "Qayta urinish". */
export function LoadError({ message }: { message: string }) {
  const router = useRouter();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-[13px] text-[var(--mk-danger-fg)]">
      <span>{message}</span>
      <Button size="sm" onClick={() => router.refresh()}>
        Qayta urinish
      </Button>
    </div>
  );
}
