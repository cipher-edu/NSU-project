import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { secretKeyConfigured } from "@/server/security/secret-box";
import { TabLinks } from "@/components/admin/TabLinks";
import { Panel } from "@/components/admin/_temp-ui";
import { pageActor } from "../_lib/action";
import { loadSetting } from "../_lib/settings-load";
import { LoadError } from "../_lib/LoadError";
import { SeoForm, TelegramForm } from "./SettingsForms";

export const metadata: Metadata = { title: "Sozlamalar" };

const TABS = [
  { id: "seo", label: "SEO" },
  { id: "telegram", label: "Telegram xabarnoma" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { actor, session } = await pageActor("settings.read");
  const readOnly = !hasPermission(session.user.role, "settings.update");
  const tab = sp.tab === "telegram" ? "telegram" : "seo";
  const s = await loadSetting<Record<string, unknown>>(actor, tab === "seo" ? "site.seo" : "telegram.notify");
  return (
    <div>
      <h1 className="mb-2 text-lg font-semibold">Sozlamalar</h1>
      <TabLinks base="/settings" tabs={TABS} active={tab} />
      <Panel title={tab === "seo" ? "SEO standartlari" : "Arizalar uchun Telegram xabarnomasi"} className="max-w-2xl">
        {s.error ? (
          <LoadError message={s.error} />
        ) : tab === "seo" ? (
          <SeoForm value={s.value as never} version={s.version} readOnly={readOnly} />
        ) : (
          <TelegramForm value={s.value as never} version={s.version} readOnly={readOnly} secretKeyOk={secretKeyConfigured()} />
        )}
      </Panel>
    </div>
  );
}
