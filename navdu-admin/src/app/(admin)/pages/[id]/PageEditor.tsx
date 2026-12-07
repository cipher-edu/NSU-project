"use client";
import { BlockEditor, type EditablePage } from "@/components/admin/BlockEditor";
import { archivePage, changePagePath, listPageVersions, publishPage, restorePageVersion, savePageDraft, unpublishPage } from "../../_lib/pages-actions";

/** Server Actions'ni BlockEditor'ga ulaydi (ruxsatlar BlockEditor ichida ham, serverda ham tekshiriladi). */
export function PageEditor({ page, siteOrigin, canEdit, canPublish }: { page: EditablePage; siteOrigin: string; canEdit: boolean; canPublish: boolean }) {
  return (
    <BlockEditor
      page={page}
      siteOrigin={siteOrigin}
      canEdit={canEdit}
      canPublish={canPublish}
      onSave={(input) => savePageDraft(page.id, input)}
      onChangePath={(input) => changePagePath(page.id, input)}
      onPublish={(input) => publishPage(page.id, input)}
      onUnpublish={(input) => unpublishPage(page.id, input)}
      onArchive={(input) => archivePage(page.id, input)}
      loadVersions={() => listPageVersions(page.id)}
      onRestore={(input) => restorePageVersion(page.id, input)}
    />
  );
}
