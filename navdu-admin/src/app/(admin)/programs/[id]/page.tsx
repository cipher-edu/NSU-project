import type { Metadata } from "next";
import { hasPermission } from "@/server/rbac";
import { loadOne, pageActor } from "../../_lib/load";
import type { ProgramRow } from "../ProgramsList";
import { ProgramEditor } from "./ProgramEditor";

export const metadata: Metadata = { title: "Ta'lim dasturi" };

export default async function ProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { actor, session } = await pageActor("programs.read");
  const role = session.user.role;
  const row = id === "new" ? null : await loadOne<ProgramRow>("programs", actor, id);
  return (
    <ProgramEditor
      row={row}
      level={row?.level ?? (sp.level === "master" ? "master" : "bachelor")}
      canSave={hasPermission(role, row ? "programs.update" : "programs.create")}
      canDelete={!!row && hasPermission(role, "programs.delete")}
    />
  );
}
