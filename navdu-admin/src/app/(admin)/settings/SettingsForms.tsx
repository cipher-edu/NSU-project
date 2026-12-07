"use client";
import { useState } from "react";
import { z } from "zod";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { Badge, Button, toast } from "@/components/admin/_temp-ui";
import type { FieldConfig, FormValues } from "@/components/admin/ResourceForm";
import { telegramTestAction } from "../_lib/telegram-actions";

type Seo = { siteUrl: string; defaultOgImage: string | null };
type Tg = { enabled: boolean; botToken: string; chatId: string };

export function SeoForm({ value, version, readOnly }: { value: Partial<Seo> | null; version: number | null; readOnly: boolean }) {
  const fields: FieldConfig[] = [
    { name: "siteUrl", label: "Sayt manzili (kanonik URL)", kind: "text", required: true, placeholder: "https://nsuni.uz", help: "sitemap, canonical va OG havolalari shu manzil bilan quriladi" },
    { name: "defaultOgImage", label: "Standart OG rasm", kind: "image", help: "Ijtimoiy tarmoqlarda ulashilganda (sahifada o'z rasmi bo'lmasa)" },
  ];
  return (
    <SettingsForm
      settingKey="site.seo"
      version={version}
      initial={{ siteUrl: value?.siteUrl ?? "", defaultOgImage: value?.defaultOgImage ?? null }}
      fields={fields}
      schema={z.object({ siteUrl: z.string({ error: "Majburiy" }).trim().regex(/^https?:\/\/[^\s/"'<>]+\/?$/, "https:// bilan boshlanadigan to'liq manzil (yo'lsiz)") }).loose()}
      toValue={(f: FormValues) => ({ siteUrl: String(f.siteUrl ?? "").trim().replace(/\/+$/, ""), defaultOgImage: (f.defaultOgImage as string) || null })}
      path="/settings"
      readOnly={readOnly}
    />
  );
}

export function TelegramForm({ value, version, readOnly, secretKeyOk = true }: { value: Partial<Tg> | null; version: number | null; readOnly: boolean; secretKeyOk?: boolean }) {
  const hasToken = !!value?.botToken;
  const fields: FieldConfig[] = [
    { name: "enabled", label: "Yangi arizalar haqida Telegramga xabar yuborish", kind: "switch" },
    {
      name: "botToken",
      label: "Bot token",
      kind: "password",
      placeholder: hasToken ? "•••••••• (saqlangan — o'zgartirish uchun yangisini kiriting)" : "123456789:AA…",
      help: "@BotFather dan olinadi. Shifrlangan holda saqlanadi va bu yerda ko'rsatilmaydi. Bo'sh qoldirsangiz — eski token saqlanadi.",
    },
    ...(hasToken ? [{ name: "clearToken", label: "Saqlangan bot tokenini o'chirish", kind: "switch" as const, help: "Yoqib saqlasangiz, mavjud token bazadan o'chiriladi." }] : []),
    { name: "chatId", label: "Chat ID", kind: "text", placeholder: "-1001234567890 yoki @kanal", help: "Botni guruhga qo'shing; guruh ID si odatda -100… bilan boshlanadi" },
  ];
  return (
    <div className="flex flex-col gap-4">
      {!secretKeyOk && (
        <div role="alert" className="rounded-[var(--mk-r-md)] border border-[var(--mk-warn-bd)] bg-[var(--mk-warn-bg)] px-3 py-2 text-[13px] text-[var(--mk-warn-fg)]">
          Diqqat: server muhitida <code>SECRET_BOX_KEY</code> sozlanmagan. Production’da Telegram tokenini saqlash bloklanadi — <code>.env</code> ga kalit qo&apos;shing.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-[var(--mk-fg-muted)]">Holat:</span>
        {value?.enabled ? <Badge tone="green">yoqilgan</Badge> : <Badge tone="gray">o&apos;chirilgan</Badge>}
        {hasToken ? <Badge tone="green">token saqlangan</Badge> : <Badge tone="amber">token yo&apos;q</Badge>}
        {value?.chatId ? <Badge tone="green">chat ID bor</Badge> : <Badge tone="amber">chat ID yo&apos;q</Badge>}
      </div>
      <SettingsForm
        settingKey="telegram.notify"
        version={version}
        initial={{ enabled: !!value?.enabled, botToken: "", clearToken: false, chatId: value?.chatId ?? "" }}
        fields={fields}
        resetOnSave
        schema={z
          .object({
            botToken: z.string().trim().refine((x) => x === "" || /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(x), "Token formati: 123456789:AA…"),
            chatId: z.string().trim().refine((x) => x === "" || /^(-?\d{1,20}|@[A-Za-z0-9_]{4,64})$/.test(x), "Raqam (masalan -1001234567890) yoki @kanal"),
          })
          .loose()}
        // Bo'sh token = eskisini saqlash; clearToken yoqilsa token tozalanadi.
        toValue={(f: FormValues) => {
          const fresh = String(f.botToken ?? "").trim();
          const token = f.clearToken ? "" : fresh || value?.botToken || "";
          return { enabled: !!f.enabled, botToken: token, chatId: String(f.chatId ?? "").trim() };
        }}
        path="/settings"
        readOnly={readOnly}
      />
      {!readOnly && <TestButton />}
    </div>
  );
}

function TestButton() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-2 border-t border-[var(--mk-line)] pt-3 text-[13px]">
      <Button
        loading={busy}
        onClick={async () => {
          setBusy(true);
          const r = await telegramTestAction();
          setBusy(false);
          if (!r.ok) return toast.error(r.message);
          if (r.data.sent) toast.success("Sinov xabari yuborildi — Telegramni tekshiring");
          else toast.error(r.data.error || (r.data.botConfigured ? "Xabar yuborilmadi: chat ID ni tekshiring" : "Bot sozlanmagan: token va chat ID ni saqlang"));
        }}
      >
        Sinov xabari yuborish
      </Button>
      <span className="text-[var(--mk-fg-subtle)]">Avval sozlamalarni saqlang — sinov saqlangan qiymatlar bilan yuboriladi.</span>
    </div>
  );
}
