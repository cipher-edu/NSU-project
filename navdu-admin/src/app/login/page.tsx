import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Kirish — NavDU boshqaruv paneli" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--mk-nav-bg)] p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3 text-[var(--mk-nav-fg)]">
          <span className="grid size-12 place-items-center overflow-hidden rounded-[var(--mk-radius-lg)] bg-white p-1 ring-1 ring-[var(--mk-gold-400)]/40">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand logo */}
            <img src="/logo.png" alt="NavDU logotipi" width={44} height={44} className="size-full object-contain" />
          </span>
          <div>
            <p className="text-sm font-semibold">NavDU — Navoiy davlat universiteti</p>
            <p className="text-xs text-[var(--mk-nav-fg-muted)]">Boshqaruv paneli</p>
          </div>
        </div>
        <div className="rounded-[var(--mk-radius-lg)] border border-[var(--mk-line)] bg-[var(--mk-surface)] p-6 shadow-[var(--mk-shadow-lg)]">
          <h1 className="text-base font-semibold text-[var(--mk-fg)]">Tizimga kirish</h1>
          <p className="mt-1 mb-5 text-[13px] text-[var(--mk-fg-muted)]">Login va parolingizni kiriting.</p>
          <LoginForm next={next} />
        </div>
        <p className="mt-4 text-center text-xs text-[var(--mk-nav-fg-muted)]">Parolni unutdingizmi? Administratorga murojaat qiling.</p>
      </div>
    </main>
  );
}
