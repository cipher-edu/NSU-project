import type { Metadata } from "next";
import { requirePageUser } from "@/server/auth";
import { Panel } from "@/components/admin/_temp-ui";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Parolni almashtirish" };

export default async function ChangePasswordPage() {
  const { user } = await requirePageUser(undefined, { allowPasswordChange: true });
  return (
    <div className="mx-auto w-full max-w-md py-6">
      <Panel title="Parolni almashtirish">
        {user.mustChangePassword && (
          <p className="mb-4 rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] px-3 py-2 text-[13px] text-[var(--mk-warning-fg)]">
            Davom etish uchun vaqtinchalik parolni o&apos;zingizning parolingizga almashtiring.
          </p>
        )}
        <ChangePasswordForm />
      </Panel>
    </div>
  );
}
