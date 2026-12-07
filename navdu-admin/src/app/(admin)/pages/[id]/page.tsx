import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pagesService } from "@/server/services/pages";
import { hasPermission } from "@/server/rbac";
import { pageActor } from "../../_lib/action";
import { toEditable } from "../../_lib/pages-map";
import { PageEditor } from "./PageEditor";

export const metadata: Metadata = { title: "Sahifa muharriri" };

export default async function PageEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { actor, session } = await pageActor("pages.read");
  let page;
  try {
    page = toEditable(await pagesService.get(actor, id));
  } catch (e) {
    if ((e as { code?: string }).code === "NOT_FOUND") notFound();
    throw e;
  }
  // Brauzer uchun sayt manzili: "Saytda ko'rish" va surat ko'rinishlari.
  const siteOrigin = (process.env.SITE_PUBLIC_URL || process.env.SITE_ASSET_ORIGIN || "http://localhost:3060").replace(/\/$/, "");
  const role = session.user.role;
  return (
    <div className="flex flex-col gap-3">
      <nav className="text-xs text-[var(--mk-fg-subtle)]">
        <Link href={page.path.startsWith("/faculties") ? "/pages?prefix=/faculties" : "/pages"} className="hover:underline">
          {page.path.startsWith("/faculties") ? "Fakultetlar" : "Sahifalar"}
        </Link>{" "}
        / {page.draft.uz.title || page.path}
      </nav>
      <PageEditor
        page={JSON.parse(JSON.stringify(page))}
        siteOrigin={siteOrigin}
        canEdit={hasPermission(role, "pages.update")}
        canPublish={hasPermission(role, "pages.publish")}
      />
    </div>
  );
}
