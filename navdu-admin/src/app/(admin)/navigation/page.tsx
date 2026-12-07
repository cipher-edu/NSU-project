import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { isAuthError } from "@/server/auth";
import { Panel } from "@/components/admin/_temp-ui";
import { pageActor } from "../_lib/action";
import { loadSetting } from "../_lib/settings-load";
import { navigation, type NavTree } from "../_lib/svc";
import { LoadError } from "../_lib/LoadError";
import { NavigationEditor } from "./NavigationEditor";
import { HeaderPhotosForm } from "./HeaderPhotosForm";

export const metadata: Metadata = { title: "Menyu" };

export default async function NavigationPage() {
  const { actor, session } = await pageActor("navigation.read");
  const canEdit = hasPermission(session.user.role, "navigation.update");
  let tree: NavTree = { stamp: "", items: [] };
  let error: string | null = null;
  try {
    tree = JSON.parse(JSON.stringify(await navigation.tree(actor))) as NavTree;
  } catch (e) {
    if (isAuthError(e)) throw e;
    error = (e as Error).message || "Menyuni yuklab bo'lmadi";
  }
  const photos = await loadSetting<string[]>(actor, "header.photos");
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-semibold">Menyu</h1>
        <p className="text-[13px] text-[var(--mk-fg-muted)]">Saytning asosiy menyusi ({navigation.maxDepth} darajagacha). O&apos;zgarishlar &quot;Saqlash&quot; bosilgandan keyin saytga chiqadi.</p>
      </div>
      {error ? (
        <Panel title="Xato">
          <LoadError message={error} />
        </Panel>
      ) : (
        <NavigationEditor nodes={tree.items} stamp={tree.stamp} canEdit={canEdit} maxDepth={navigation.maxDepth} />
      )}
      <Panel title="Header bo'lim suratlari" className="max-w-3xl">
        {photos.error ? <LoadError message={photos.error} /> : <HeaderPhotosForm value={photos.value} version={photos.version} readOnly={!canEdit} />}
      </Panel>
    </div>
  );
}
