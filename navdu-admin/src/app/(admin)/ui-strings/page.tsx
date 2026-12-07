import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { Panel } from "@/components/admin/_temp-ui";
import { UiStringsEditor } from "@/components/admin/UiStringsEditor";
import { pageActor } from "../_lib/action";
import { loadUiStrings } from "../_lib/ui-load";
import { LoadError } from "../_lib/LoadError";

export const metadata: Metadata = { title: "Interfeys matnlari" };

export default async function UiStringsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { actor, session } = await pageActor("ui.read");
  const { rows, error } = await loadUiStrings(actor);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-lg font-semibold">Interfeys matnlari</h1>
        <p className="text-[13px] text-[var(--mk-fg-muted)]">Saytdagi tugma, sarlavha va yorliqlar matni. Bo&apos;sh RU/EN — saytda o&apos;zbekcha ko&apos;rsatiladi.</p>
      </div>
      {error ? (
        <Panel title="Xato">
          <LoadError message={error} />
        </Panel>
      ) : (
        <UiStringsEditor rows={rows} canEdit={hasPermission(session.user.role, "ui.update")} path="/ui-strings" showGroups initialGroup={sp.group} />
      )}
    </div>
  );
}
