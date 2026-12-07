"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ResourceListPage } from "@/components/admin/ResourceListPage";
import { Badge, Button, ConfirmDialog, Drawer, Field, Switch, inputCls, toast } from "@/components/admin/_temp-ui";
import { formatDateTime, formatRelative, type ListMeta } from "@/components/admin/types";
import { createUser, resetUserPassword, revokeUserSessions, updateUser } from "../_lib/users-actions";

export type UserRow = {
  id: string;
  name: string;
  login: string;
  email: string | null;
  role: string;
  status: string;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  lockedUntil: string | null;
  mustChangePassword: boolean;
  updatedAt?: string;
};

const ROLE_HELP: Record<string, string> = {
  owner: "Hammasi: foydalanuvchilar, xavfsizlik, audit.",
  admin: "Kontent, arizalar, sozlamalar, audit. Foydalanuvchi va xavfsizlik boshqaruvisiz.",
  editor: "Sayt kontenti: sahifalar (nashr bilan), menyu, bosh sahifa, matnlar, yangiliklar, dasturlar, media.",
  operator: "Boshqaruv paneli va arizalar (holat, izoh).",
};

type Draft = { name: string; login: string; email: string; role: string; active: boolean };
const emptyDraft: Draft = { name: "", login: "", email: "", role: "editor", active: true };

export const ROLE_LABEL: Record<string, string> = { owner: "Egasi", admin: "Administrator", editor: "Muharrir", operator: "Operator" };
const ROLE_TONE: Record<string, "violet" | "blue" | "teal" | "amber" | "gray"> = { owner: "violet", admin: "blue", editor: "teal", operator: "amber" };

export function UsersView(p: { rows: UserRow[]; meta: ListMeta; error: string | null; meId: string; canUpdate: boolean; canCreate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<UserRow | null>(null);
  const [ask, setAsk] = useState<"reset" | "revoke" | null>(null);
  const [pw, setPw] = useState<string | null>(null);
  const [form, setForm] = useState<{ mode: "create" | "edit"; draft: Draft } | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ login: string; password: string } | null>(null);
  // keep the open drawer in sync after router.refresh()
  useEffect(() => {
    if (open) setOpen((o) => (o ? (p.rows.find((r) => r.id === o.id) ?? o) : o));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.rows]);

  const startEdit = (u: UserRow) => {
    setErrs({});
    setForm({ mode: "edit", draft: { name: u.name, login: u.login, email: u.email ?? "", role: u.role, active: u.status === "active" } });
  };
  const validate = (d: Draft) => {
    const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = "Ism kamida 2 ta belgi";
    if (!/^[a-z0-9._-]{3,40}$/.test(d.login.trim().toLowerCase())) e.login = "3–40 ta kichik lotin harf, raqam, '.', '_', '-'";
    if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) e.email = "Email noto'g'ri";
    return e;
  };
  const save = async () => {
    if (!form) return;
    const d = form.draft;
    const e = validate(d);
    setErrs(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    const base = { name: d.name.trim(), login: d.login.trim().toLowerCase(), email: d.email.trim() || null, role: d.role };
    if (form.mode === "create") {
      const r = await createUser(base);
      setSaving(false);
      if (!r.ok) return (setErrs(r.fields ?? {}), toast.error(r.message));
      setForm(null);
      setCreated({ login: base.login, password: r.data.password });
      toast.success("Foydalanuvchi yaratildi");
    } else if (open) {
      const r = await updateUser(open.id, { name: base.name, email: base.email, role: base.role, status: d.active ? "active" : "disabled", updatedAt: open.updatedAt });
      setSaving(false);
      if (!r.ok) {
        if (r.code === "CONFLICT") toast.error("Boshqa foydalanuvchi bu yozuvni o'zgartirgan. Sahifa yangilandi — qayta tahrirlang.");
        else toast.error(r.message);
        setErrs(r.fields ?? {});
        router.refresh();
        return;
      }
      setForm(null);
      toast.success("Saqlandi");
    }
    router.refresh();
  };
  const toggleStatus = async (u: UserRow) => {
    const r = await updateUser(u.id, { status: u.status === "active" ? "disabled" : "active", updatedAt: u.updatedAt });
    if (r.ok) toast.success(u.status === "active" ? "Bloklandi, sessiyalari tugatildi" : "Faollashtirildi");
    else toast.error(r.message);
    router.refresh();
  };
  const locked = (u: UserRow) => !!u.lockedUntil && new Date(u.lockedUntil) > new Date();

  return (
    <>
      <ResourceListPage<UserRow>
        title="Foydalanuvchilar"
        description="Admin panel xodimlari va ularning rollari."
        rows={p.rows}
        meta={p.meta}
        error={p.error}
        getRowId={(r) => r.id}
        onRowClick={(u) => (setOpen(u), setPw(null))}
        onCreate={p.canCreate ? () => (setErrs({}), setForm({ mode: "create", draft: emptyDraft })) : undefined}
        createLabel="Yangi foydalanuvchi"
        searchPlaceholder="Ism, login yoki email…  /"
        columns={[
          {
            key: "name",
            header: "Ism",
            sortable: true,
            cell: (u) => (
              <span className="flex flex-col">
                <span className="font-medium">
                  {u.name} {u.id === p.meId && <span className="text-xs text-[var(--mk-fg-subtle)]">(siz)</span>}
                </span>
                <span className="text-xs text-[var(--mk-fg-subtle)]">{u.email ?? ""}</span>
              </span>
            ),
          },
          { key: "login", header: "Login", sortable: true, cell: (u) => <code className="text-xs">{u.login}</code> },
          { key: "role", header: "Rol", sortable: true, cell: (u) => <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role] ?? u.role}</Badge> },
          {
            key: "status",
            header: "Holat",
            cell: (u) =>
              u.status !== "active" ? <Badge tone="gray">O&apos;chirilgan</Badge> : locked(u) ? <Badge tone="red">Bloklangan</Badge> : u.mustChangePassword ? <Badge tone="amber">Parol almashtirilmagan</Badge> : <Badge tone="green">Faol</Badge>,
          },
          { key: "lastLoginAt", header: "Oxirgi kirish", sortable: true, cell: (u) => (u.lastLoginAt ? <span title={`${formatDateTime(u.lastLoginAt)} · ${u.lastLoginIp ?? ""}`}>{formatRelative(u.lastLoginAt)}</span> : "—") },
        ]}
        filters={[
          { key: "role", label: "Rol", options: Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })) },
          { key: "status", label: "Holat", options: [{ value: "active", label: "Faol" }, { value: "disabled", label: "O'chirilgan" }] },
        ]}
      />
      <Drawer
        open={!!open}
        onClose={() => (setOpen(null), setPw(null))}
        title={open?.name ?? ""}
        width={480}
        footer={
          p.canUpdate && open ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => startEdit(open)}>Tahrirlash</Button>
              {open.id !== p.meId && (
                <Button variant={open.status === "active" ? "danger" : "secondary"} onClick={() => toggleStatus(open)}>
                  {open.status === "active" ? "Bloklash" : "Faollashtirish"}
                </Button>
              )}
              <Button onClick={() => setAsk("revoke")}>Sessiyalarni tugatish</Button>
              <Button variant="primary" disabled={open.id === p.meId} onClick={() => setAsk("reset")}>
                Parolni tiklash
              </Button>
            </div>
          ) : undefined
        }
      >
        {open && (
          <div className="flex flex-col gap-3 text-[13px]">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-[var(--mk-fg-muted)]">Login</dt>
              <dd className="font-mono">{open.login}</dd>
              <dt className="text-[var(--mk-fg-muted)]">Email</dt>
              <dd>{open.email ?? "—"}</dd>
              <dt className="text-[var(--mk-fg-muted)]">Rol</dt>
              <dd>{ROLE_LABEL[open.role] ?? open.role}</dd>
              <dt className="text-[var(--mk-fg-muted)]">Oxirgi kirish</dt>
              <dd>{open.lastLoginAt ? `${formatDateTime(open.lastLoginAt)} · ${open.lastLoginIp ?? ""}` : "—"}</dd>
              {locked(open) && (
                <>
                  <dt className="text-[var(--mk-fg-muted)]">Bloklangan</dt>
                  <dd className="text-[var(--mk-danger-fg)]">{formatDateTime(open.lockedUntil)} gacha</dd>
                </>
              )}
            </dl>
            {pw && (
              <div role="status" className="rounded-[var(--mk-radius-md)] border border-[var(--mk-warning-line)] bg-[var(--mk-warning-soft)] p-3">
                <p className="font-medium text-[var(--mk-warning-fg)]">Vaqtinchalik parol (faqat hozir ko&apos;rinadi):</p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="rounded bg-[var(--mk-surface)] px-2 py-1 font-mono text-sm select-all">{pw}</code>
                  <Button size="sm" onClick={() => void navigator.clipboard.writeText(pw).then(() => toast.success("Nusxalandi")).catch(() => toast.error("Nusxalab bo'lmadi"))}>
                    Nusxalash
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--mk-fg-muted)]">Foydalanuvchi birinchi kirishda parolni almashtiradi. Barcha sessiyalari tugatildi.</p>
              </div>
            )}
            <p className="text-xs text-[var(--mk-fg-subtle)]">{ROLE_HELP[open.role]}</p>
          </div>
        )}
      </Drawer>
      <Drawer
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.mode === "create" ? "Yangi foydalanuvchi" : `Tahrirlash: ${open?.name ?? ""}`}
        width={480}
        footer={
          <>
            <Button onClick={() => setForm(null)}>Orqaga</Button>
            <Button variant="primary" disabled={saving} onClick={save}>
              {saving ? "Saqlanmoqda…" : form?.mode === "create" ? "Yaratish" : "Saqlash"}
            </Button>
          </>
        }
      >
        {form && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {(() => {
              const d = form.draft;
              const set = (patch: Partial<Draft>) => setForm({ ...form, draft: { ...d, ...patch } });
              const self = form.mode === "edit" && open?.id === p.meId;
              return (
                <>
                  <Field label="Ism" required error={errs.name} htmlFor="u-name">
                    <input id="u-name" className={inputCls} value={d.name} aria-invalid={!!errs.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
                  </Field>
                  <Field label="Login" required error={errs.login} help={form.mode === "edit" ? "Login o'zgarmaydi" : "Kichik lotin harflar, raqam, . _ -"} htmlFor="u-login">
                    <input id="u-login" className={inputCls} value={d.login} disabled={form.mode === "edit"} aria-invalid={!!errs.login} autoCapitalize="off" onChange={(e) => set({ login: e.target.value })} />
                  </Field>
                  <Field label="Email" error={errs.email} htmlFor="u-email">
                    <input id="u-email" type="email" className={inputCls} value={d.email} aria-invalid={!!errs.email} onChange={(e) => set({ email: e.target.value })} />
                  </Field>
                  <Field label="Rol" required error={errs.role} help={self ? "O'z rolingizni o'zgartira olmaysiz" : ROLE_HELP[d.role]} htmlFor="u-role">
                    <select id="u-role" className={inputCls} value={d.role} disabled={self} onChange={(e) => set({ role: e.target.value })}>
                      {Object.entries(ROLE_LABEL).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {form.mode === "edit" && !self && (
                    <label className="flex items-center gap-2 text-[13px]">
                      <Switch checked={d.active} onCheckedChange={(v) => set({ active: v })} label="Faol" />
                      {d.active ? "Faol" : "Bloklangan (kira olmaydi)"}
                    </label>
                  )}
                  {form.mode === "create" && <p className="text-xs text-[var(--mk-fg-subtle)]">Vaqtinchalik parol avtomatik yaratiladi va bir marta ko&apos;rsatiladi. Birinchi kirishda foydalanuvchi uni almashtiradi.</p>}
                  {form.mode === "edit" && <p className="text-xs text-[var(--mk-fg-subtle)]">Rol yoki bloklash o&apos;zgarsa, foydalanuvchining sessiyalari tugatiladi.</p>}
                  <button type="submit" hidden />
                </>
              );
            })()}
          </form>
        )}
      </Drawer>
      <ConfirmDialog open={!!created} title="Foydalanuvchi yaratildi" confirmLabel="Tayyor" cancelLabel="Yopish" onCancel={() => setCreated(null)} onConfirm={() => setCreated(null)}>
        {created && (
          <div className="mt-2 flex flex-col gap-2 text-[13px]">
            <p>
              Login: <code className="font-mono">{created.login}</code>
            </p>
            <p className="font-medium text-[var(--mk-warning-fg)]">Vaqtinchalik parol (faqat hozir ko&apos;rinadi):</p>
            <div className="flex items-center gap-2">
              <code className="rounded bg-[var(--mk-sunken)] px-2 py-1 font-mono text-sm select-all">{created.password}</code>
              <Button size="sm" onClick={() => void navigator.clipboard.writeText(created.password).then(() => toast.success("Nusxalandi")).catch(() => toast.error("Nusxalab bo'lmadi"))}>
                Nusxalash
              </Button>
            </div>
          </div>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!ask}
        title={ask === "reset" ? "Parolni tiklash" : "Sessiyalarni tugatish"}
        body={ask === "reset" ? `${open?.name} uchun yangi vaqtinchalik parol yaratiladi, joriy sessiyalari tugatiladi.` : `${open?.name} barcha qurilmalardan chiqariladi.`}
        confirmLabel={ask === "reset" ? "Tiklash" : "Tugatish"}
        tone="danger"
        onCancel={() => setAsk(null)}
        onConfirm={async () => {
          const a = ask;
          setAsk(null);
          if (!open) return;
          if (a === "reset") {
            const r = await resetUserPassword(open.id);
            if (r.ok) setPw(r.data.password);
            else toast.error(r.message);
          } else {
            const r = await revokeUserSessions(open.id);
            if (r.ok) toast.success(`${r.data.count} ta sessiya tugatildi`);
            else toast.error(r.message);
          }
          router.refresh();
        }}
      />
    </>
  );
}
