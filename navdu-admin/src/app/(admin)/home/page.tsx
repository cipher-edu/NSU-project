import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { Panel } from "@/components/admin/_temp-ui";
import { UiStringsEditor } from "@/components/admin/UiStringsEditor";
import { pageActor } from "../_lib/action";
import { loadSetting } from "../_lib/settings-load";
import { loadUiStrings } from "../_lib/ui-load";
import { pageOptions } from "../_lib/svc";
import { LoadError } from "../_lib/LoadError";
import { HomeSectionsForm, type HomeSections } from "./HomeSectionsForm";

export const metadata: Metadata = { title: "Bosh sahifa" };

export default async function HomeSettingsPage() {
  const { actor, session } = await pageActor("home.read");
  const role = session.user.role;
  const canUi = hasPermission(role, "ui.read");
  const [s, opts, ui] = await Promise.all([
    loadSetting<HomeSections>(actor, "home.sections"),
    pageOptions(actor),
    canUi ? loadUiStrings(actor, { match: (k) => k.startsWith("home.") || k.startsWith("common.") }) : Promise.resolve({ rows: [], error: null }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold">Bosh sahifa</h1>
        <p className="text-[13px] text-[var(--mk-fg-muted)]">Bo&apos;limlar ko&apos;rinishi, raqamlar, kartalar va suratlar. Matnlar — pastda.</p>
      </div>
      <Panel title="Bo'limlar va ma'lumotlar" className="max-w-4xl">
        {s.error ? <LoadError message={s.error} /> : <HomeSectionsForm value={s.value} version={s.version} readOnly={!hasPermission(role, "home.update")} pageOptions={opts} />}
      </Panel>
      {canUi &&
        (ui.error ? (
          <Panel title="Matnlar">
            <LoadError message={ui.error} />
          </Panel>
        ) : (
          <UiStringsEditor rows={ui.rows} canEdit={hasPermission(role, "ui.update")} path="/home" showGroups title="Bosh sahifa matnlari" description="home.* va common.* kalitlari. Bo'sh RU/EN — saytda o'zbekcha ko'rsatiladi." />
        ))}
    </div>
  );
}
