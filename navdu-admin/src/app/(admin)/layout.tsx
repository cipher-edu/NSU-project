import { AdminShell } from "@/components/shell/AdminShell";
import { navForUser, themeInitScript, withBadges } from "@/components/shell/nav";
import { shellStrings } from "@/components/shell/shellStrings";
import { requirePageUser } from "@/server/auth";
import { logoutAction } from "@/server/auth/actions";
import { hasPermission } from "@/server/rbac";
import { actorFrom } from "./_lib/action";
import { crud } from "./_lib/svc";

/** Yangi arizalar soni (menyu badge). Xato bo'lsa — badge'siz. */
async function newLeadsCount(session: Awaited<ReturnType<typeof requirePageUser>>): Promise<number> {
  if (!hasPermission(session.user.role, "leads.read")) return 0;
  try {
    const actor = await actorFrom(session);
    const r = await crud("leads").list(actor, { page: 1, size: 1, sort: [], filter: { status: "new" } });
    return r.meta.total;
  } catch {
    return 0;
  }
}

/**
 * Admin qobig'i (D1). Har bir (admin) sahifa uchun sessiya majburiy.
 * allowPasswordChange: /account/password shu layout ostida; sahifalar o'z ruxsatini requirePageUser(perm) bilan tekshiradi.
 * Menyu serverda RBAC bo'yicha filtrlanadi — yashirish faqat UX, haqiqiy tekshiruv xizmatlarda.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requirePageUser(undefined, { allowPasswordChange: true });
  const { user } = session;
  const nav = user.mustChangePassword ? [] : withBadges(navForUser(user), { leads: await newLeadsCount(session) });

  return (
    <>
      {/* Saqlangan mavzuni chizishdan oldin qo'llash */}
      <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      <AdminShell nav={nav} user={{ name: user.name, email: user.email ?? undefined, roleLabel: shellStrings.roles[user.role] ?? user.role }} logoutAction={logoutAction}>
        {children}
      </AdminShell>
    </>
  );
}
