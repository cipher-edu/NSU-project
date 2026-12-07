"use client";
import { useActionState, useState } from "react";
import { changePasswordAction, type AuthFormState } from "@/server/auth/actions";
import { Button, Field, inputCls } from "@/components/admin/_temp-ui";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(changePasswordAction, null);
  const [mismatch, setMismatch] = useState<string | null>(null);
  const f = state?.fields ?? {};
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        if (fd.get("newPassword") !== fd.get("confirm")) {
          e.preventDefault();
          setMismatch("Parollar mos emas");
        } else setMismatch(null);
      }}
      className="flex flex-col gap-4"
    >
      {state && !state.ok && !f.currentPassword && !f.newPassword && !f.confirm && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-danger-line)] bg-[var(--mk-danger-soft)] px-3 py-2 text-[13px] text-[var(--mk-danger-fg)]">
          {state.error}
        </div>
      )}
      <Field label="Joriy parol" htmlFor="currentPassword" error={f.currentPassword} required>
        <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required aria-invalid={!!f.currentPassword} className={inputCls} />
      </Field>
      <Field label="Yangi parol" htmlFor="newPassword" error={f.newPassword} help="Kamida 10 belgi" required>
        <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} required aria-invalid={!!f.newPassword} className={inputCls} />
      </Field>
      <Field label="Yangi parolni takrorlang" htmlFor="confirm" error={mismatch ?? f.confirm ?? undefined} required>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required aria-invalid={!!(mismatch || f.confirm)} className={inputCls} />
      </Field>
      <Button type="submit" variant="primary" loading={pending}>
        Saqlash
      </Button>
    </form>
  );
}
