"use client";
import { useActionState, useState } from "react";
import { loginAction, type AuthFormState } from "@/server/auth/actions";
import { Button, Field, inputCls } from "@/components/admin/_temp-ui";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(loginAction, null);
  const [show, setShow] = useState(false);
  const fields = state?.fields ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state && !state.ok && !fields.login && !fields.password && (
        <div role="alert" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-danger-line)] bg-[var(--mk-danger-soft)] px-3 py-2 text-[13px] text-[var(--mk-danger-fg)]">
          {state.error}
        </div>
      )}
      <Field label="Login yoki email" htmlFor="login" error={fields.login} required>
        <input
          id="login"
          name="login"
          autoComplete="username"
          autoFocus
          required
          maxLength={120}
          aria-invalid={!!fields.login}
          className={`${inputCls} h-10`}
        />
      </Field>
      <Field label="Parol" htmlFor="password" error={fields.password} required>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={256}
            aria-invalid={!!fields.password}
            className={`${inputCls} h-10 pr-20`}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-1 h-8 -translate-y-1/2 rounded px-2 text-xs text-[var(--mk-fg-muted)] hover:bg-[var(--mk-hover)]"
            aria-pressed={show}
          >
            {show ? "Yashirish" : "Ko'rsatish"}
          </button>
        </div>
      </Field>
      <Button type="submit" variant="primary" loading={pending} className="h-10 w-full">
        Kirish
      </Button>
    </form>
  );
}
