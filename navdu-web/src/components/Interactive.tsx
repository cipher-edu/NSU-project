"use client";

import { useId, useRef, useState } from "react";
import { fill } from "@/lib/i18n";
import { useI18n } from "./I18n";

/** Tablar: klaviatura (chap/o'ng) bilan ham boshqariladi. */
export function Tabs({ tabs }: { tabs: { label: string; html: string }[] }) {
  const [active, setActive] = useState(0);
  const id = useId();
  return (
    <div className="b-tabs">
      <div className="b-tabs__list" role="tablist">
        {tabs.map((t, i) => (
          <button
            key={i}
            role="tab"
            id={`${id}-t${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-p${i}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!d) return;
              const n = (active + d + tabs.length) % tabs.length;
              setActive(n);
              document.getElementById(`${id}-t${n}`)?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${id}-p${i}`}
          aria-labelledby={`${id}-t${i}`}
          hidden={i !== active}
          className="prose"
          dangerouslySetInnerHTML={{ __html: t.html }}
        />
      ))}
    </div>
  );
}

const LEVELS = ["bachelor", "master", "phd", "foreign", "other"] as const;

// Yangi interfeys matnlari: admin `ui_strings` da bo'lmasa shu zaxira matnlar ishlatiladi.
const EXTRA: Record<string, Record<"uz" | "ru" | "en", string>> = {
  "form.sending": { uz: "Yuborilmoqda…", ru: "Отправка…", en: "Sending…" },
  "form.sentNumber": {
    uz: "Arizangiz qabul qilindi. Ariza raqami: {number}. Tez orada siz bilan bog‘lanamiz.",
    ru: "Ваша заявка принята. Номер заявки: {number}. Мы скоро свяжемся с вами.",
    en: "Your application has been received. Application number: {number}. We will contact you soon.",
  },
  "form.error": {
    uz: "Arizani yuborib bo‘lmadi. Iltimos, qayta urinib ko‘ring yoki pochta orqali yuboring:",
    ru: "Не удалось отправить заявку. Попробуйте ещё раз или отправьте по почте:",
    en: "The application could not be sent. Please try again or send it by email:",
  },
  "form.hintApi": {
    uz: "Ariza universitet qabul komissiyasiga yuboriladi. Savollar bo‘lsa: {email}",
    ru: "Заявка будет отправлена в приёмную комиссию университета. По вопросам: {email}",
    en: "Your application will be sent to the university admissions office. Questions: {email}",
  },
  "form.sentDuplicate": {
    uz: "Arizangiz allaqachon qabul qilingan. Tez orada siz bilan bog‘lanamiz.",
    ru: "Ваша заявка уже принята. Мы скоро свяжемся с вами.",
    en: "Your application has already been received. We will contact you soon.",
  },
  "form.rateLimit": {
    uz: "Juda ko‘p so‘rov yuborildi. Iltimos, birozdan keyin qayta urinib ko‘ring.",
    ru: "Слишком много запросов. Пожалуйста, попробуйте чуть позже.",
    en: "Too many requests. Please try again shortly.",
  },
  "form.errorMail": { uz: "Pochta orqali yuborish", ru: "Отправить по почте", en: "Send by email" },
};

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; number: string | null; duplicate?: boolean }
  | { kind: "validation"; message: string }
  | { kind: "error"; mailto: string };

/**
 * Ariza va aloqa formasi: sayt serveridagi /api/apply orqali admin panelning "Arizalar" bo'limiga yuboriladi.
 * Server ishlamasa (yoki statik eksport — cPanel) foydalanuvchiga pochta (mailto) zaxira havolasi ko'rsatiladi.
 */
export function ContactForm() {
  const { t, lang, contact } = useI18n();
  const x = (key: keyof typeof EXTRA) => (t as Record<string, string>)[key] || EXTRA[key][lang];
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const idemRef = useRef<string | null>(null);
  const nextIdem = () => {
    if (!idemRef.current) idemRef.current = crypto.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return idemRef.current;
  };
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "sending") return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const get = (k: string) => String(data.get(k) ?? "").trim();
    const level = get("level");
    const levelLabel = (t as Record<string, string>)[`form.level.${level}`] ?? level;
    const body = [
      `${t["form.name"]}: ${get("name")}`,
      `${t["form.phone"]}: ${get("phone")}`,
      get("email") && `${t["form.email"]}: ${get("email")}`,
      `${t["form.level"]}: ${levelLabel}`,
      "",
      get("message"),
    ]
      .filter((l) => l !== "")
      .join("\n");
    const mailto = `mailto:${contact.admission}?subject=${encodeURIComponent(fill(t["form.subject"], { level: levelLabel }))}&body=${encodeURIComponent(body)}`;
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": nextIdem() },
        body: JSON.stringify({
          kind: "admission",
          name: get("name"),
          phone: get("phone"),
          email: get("email") || undefined,
          level,
          message: get("message"),
          lang,
          sourcePath: window.location.pathname,
          website: get("website"),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { number?: string | null; duplicate?: boolean };
        error?: { message?: string; fields?: Record<string, string> };
      } | null;
      if (res.status === 400) {
        const firstField = json?.error?.fields ? Object.values(json.error.fields)[0] : undefined;
        setStatus({ kind: "validation", message: firstField || json?.error?.message || x("form.error") });
        return;
      }
      if (res.status === 429) {
        setStatus({ kind: "validation", message: json?.error?.message || x("form.rateLimit") });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      if (json?.data?.duplicate) {
        setStatus({ kind: "sent", number: null, duplicate: true });
        idemRef.current = null;
        form.reset();
        return;
      }
      if (!json?.data?.number) throw new Error(String(res.status));
      setStatus({ kind: "sent", number: json.data.number });
      idemRef.current = null;
      form.reset();
    } catch {
      setStatus({ kind: "error", mailto });
    }
  };
  return (
    <form className="b-form" onSubmit={onSubmit}>
      <label>
        <span>
          {t["form.name"]}<i aria-hidden="true"> *</i>
        </span>
        <input name="name" required autoComplete="name" minLength={2} maxLength={100} />
      </label>
      <label>
        <span>
          {t["form.phone"]}<i aria-hidden="true"> *</i>
        </span>
        <input name="phone" type="tel" required autoComplete="tel" placeholder="+998 __ ___-__-__" minLength={9} maxLength={25} />
      </label>
      <label>
        <span>{t["form.email"]}</span>
        <input name="email" type="email" autoComplete="email" maxLength={160} />
      </label>
      <label>
        <span>{t["form.level"]}</span>
        <select name="level">
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {t[`form.level.${l}`]}
            </option>
          ))}
        </select>
      </label>
      {/* Bot tuzog'i: odam ko'rmaydi va to'ldirmaydi. */}
      <label className="b-form__hp" aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <span>Website</span>
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="is-wide">
        <span>
          {t["form.message"]}<i aria-hidden="true"> *</i>
        </span>
        <textarea name="message" required rows={5} maxLength={3000} />
      </label>
      <div className="b-form__foot is-wide">
        <button className="btn btn--solid" type="submit" disabled={status.kind === "sending"} aria-busy={status.kind === "sending"}>
          {status.kind === "sending" ? x("form.sending") : t["form.send"]}
        </button>
        <p role="status">
          {status.kind === "sent" ? (
            status.duplicate || !status.number ? x("form.sentDuplicate") : fill(x("form.sentNumber"), { number: status.number })
          ) : status.kind === "validation" ? (
            status.message
          ) : status.kind === "error" ? (
            <>
              {x("form.error")} <a href={status.mailto}>{x("form.errorMail")}</a> ({contact.admission})
            </>
          ) : (
            fill(x("form.hintApi"), { email: contact.admission })
          )}
        </p>
      </div>
    </form>
  );
}
