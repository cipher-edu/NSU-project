import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { Panel } from "@/components/admin/_temp-ui";
import { UiStringsEditor } from "@/components/admin/UiStringsEditor";
import { pageActor } from "../_lib/action";
import { loadSetting } from "../_lib/settings-load";
import { loadUiStrings } from "../_lib/ui-load";
import { LoadError } from "../_lib/LoadError";
import { ContactForm, type Contact } from "./ContactForm";

export const metadata: Metadata = { title: "Footer va aloqa" };

const isFooterKey = (k: string) => k.startsWith("footer.") || k.startsWith("brand.") || k === "site.address" || k.startsWith("site.address.");

export default async function FooterPage() {
  const { actor, session } = await pageActor("home.read");
  const role = session.user.role;
  const canUi = hasPermission(role, "ui.read");
  const [s, ui] = await Promise.all([loadSetting<Contact>(actor, "site.contact"), canUi ? loadUiStrings(actor, { match: isFooterKey }) : Promise.resolve({ rows: [], error: null })]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold">Footer va aloqa</h1>
        <p className="text-[13px] text-[var(--mk-fg-muted)]">Saytning pastki qismi, aloqa ma&apos;lumotlari va ijtimoiy tarmoqlar.</p>
      </div>
      <Panel title="Aloqa ma'lumotlari" className="max-w-3xl">
        {s.error ? <LoadError message={s.error} /> : <ContactForm value={s.value} version={s.version} readOnly={!hasPermission(role, "home.update")} />}
      </Panel>
      {canUi &&
        (ui.error ? (
          <Panel title="Matnlar">
            <LoadError message={ui.error} />
          </Panel>
        ) : (
          <UiStringsEditor rows={ui.rows} canEdit={hasPermission(role, "ui.update")} path="/footer" title="Footer matnlari" description="footer.*, brand.* va site.address kalitlari." />
        ))}
    </div>
  );
}
