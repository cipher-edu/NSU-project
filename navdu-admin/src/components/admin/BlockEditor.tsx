"use client";
/**
 * BlockEditor (D2) — NavDU sahifa muharriri.
 * Til tablari UZ/RU/EN: har tilning o'z sarlavha/lead/desc/tag/date, yon menyu (nav), HTML va bloklar ro'yxati.
 * Bloklar saytdagi bilan bir xil tekis shaklda ({type, ...props}); 20 tur — `blocks.ts`.
 * Qoralamani saqlash (⌘S), E'lon qilish, E'londan olish, Arxivlash, Versiyalar (tiklash), "Saytda ko'rish",
 * optimistik qulf (409 → ziddiyat banneri), saqlanmagan o'zgarish ogohlantirishi.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Badge, Button, ConfirmDialog, Drawer, FieldRow, IconButton, Input, Modal, Select, Switch, Textarea, useToast, cn } from "@/components/ui";
import { MediaPickerDialog } from "./MediaPicker";
import { RichTextEditor } from "./RichTextEditor";
import {
  BLOCK_GROUPS,
  BLOCK_MAP,
  BLOCKS,
  blockErrors,
  ICONS,
  isEmptyContent,
  LANGS,
  newBlock,
  newBlockId,
  type Block,
  type FieldDef,
  type Lang,
  type PageContent,
  type PageContentI18n,
} from "./blocks";
import type { ActionResult } from "./types";

/* ───────── Turlar ───────── */

export type PageStatusName = "draft" | "published" | "archived";
export type EditablePage = {
  id: string;
  path: string;
  status: PageStatusName;
  version: number;
  draft: PageContentI18n;
  hasPublished: boolean;
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
};
export type PageVersionRow = { version: number; status: string; note: string | null; createdAt: string };
type PageState = { version: number; status: PageStatusName; hasPublished: boolean; hasUnpublishedChanges: boolean; publishedAt: string | null; updatedAt: string };

export type BlockEditorProps = {
  page: EditablePage;
  /** Sayt manzili (SITE_ASSET_ORIGIN): "Saytda ko'rish" va surat ko'rinishlari uchun. */
  siteOrigin: string;
  canEdit: boolean;
  canPublish: boolean;
  onSave: (input: { draft: PageContentI18n; version: number }) => Promise<ActionResult<PageState>>;
  onChangePath: (input: { path: string; version: number }) => Promise<ActionResult<PageState & { path: string }>>;
  onPublish: (input: { version: number; note?: string }) => Promise<ActionResult<PageState>>;
  onUnpublish: (input: { version: number }) => Promise<ActionResult<PageState>>;
  onArchive: (input: { version: number }) => Promise<ActionResult<PageState>>;
  loadVersions: () => Promise<ActionResult<PageVersionRow[]>>;
  onRestore: (input: { fromVersion: number; version: number }) => Promise<ActionResult<EditablePage>>;
};

const LANG_LABEL: Record<Lang, string> = { uz: "O'zbekcha", ru: "Ruscha", en: "Inglizcha" };
const STATUS: Record<PageStatusName, { label: string; tone: "neutral" | "success" | "warning" }> = {
  draft: { label: "Qoralama", tone: "neutral" },
  published: { label: "E'lon qilingan", tone: "success" },
  archived: { label: "Arxiv", tone: "warning" },
};

/** Sayt suratlari (/img/…) admin'da sayt manzili orqali ko'rsatiladi. */
const OriginCtx = createContext("");
const assetUrl = (origin: string, v: string) => (/^https?:\/\//.test(v) || v.startsWith("/uploads/") ? v : `${origin}${v.startsWith("/") ? "" : "/"}${v}`);

export const siteUrl = (origin: string, lang: Lang, path: string) => `${origin}${lang === "uz" ? "" : `/${lang}`}${path === "/" ? (lang === "uz" ? "/" : "") : path}`;

type Sel = "page" | "nav" | "html" | "seo" | string;

/* ───────── Asosiy komponent ───────── */

export function BlockEditor(props: BlockEditorProps) {
  const { page, siteOrigin, canEdit, canPublish } = props;
  const toast = useToast();
  const [draft, setDraft] = useState<PageContentI18n>(page.draft);
  const [saved, setSaved] = useState(() => JSON.stringify(page.draft));
  const [path, setPath] = useState(page.path);
  const [state, setState] = useState<PageState>({
    version: page.version,
    status: page.status,
    hasPublished: page.hasPublished,
    hasUnpublishedChanges: page.hasUnpublishedChanges,
    publishedAt: page.publishedAt,
    updatedAt: page.updatedAt ?? new Date().toISOString(),
  });
  const [lang, setLang] = useState<Lang>("uz");
  const [sel, setSel] = useState<Sel>("page");
  const [busy, setBusy] = useState<null | "save" | "publish" | "unpublish" | "archive" | "path" | "restore">(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<null | "unpublish" | "archive" | "copy" | { del: string }>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [note, setNote] = useState("");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<PageVersionRow[] | null>(null);

  const dirty = JSON.stringify(draft) !== saved;
  const ref = useRef({ draft, version: state.version, dirty, busy });
  ref.current = { draft, version: state.version, dirty, busy };

  const content = draft[lang];
  const blocks = useMemo(() => content.blocks ?? [], [content.blocks]);

  /* ── xatolar ── */
  const errors = useMemo(() => {
    const out: Record<Lang, { page: Record<string, string>; blocks: Record<string, Record<string, string>> }> = {
      uz: { page: {}, blocks: {} },
      ru: { page: {}, blocks: {} },
      en: { page: {}, blocks: {} },
    };
    for (const l of LANGS) {
      const c = draft[l];
      if (l !== "uz" && isEmptyContent(c)) continue;
      if (!c.title.trim()) out[l].page.title = "Sarlavha majburiy";
      c.nav?.items.forEach((it, i) => {
        if (!it.label.trim()) out[l].page[`nav.${i}.label`] = "Nomi majburiy";
        if (!/^(\/|#|https?:\/\/)/.test(it.href.trim())) out[l].page[`nav.${i}.href`] = "Havola '/', '#' yoki 'https://' bilan boshlansin";
      });
      for (const b of c.blocks ?? []) {
        const e = blockErrors(b);
        if (Object.keys(e).length) out[l].blocks[b.id ?? ""] = e;
      }
    }
    return out;
  }, [draft]);
  const errorCount = LANGS.reduce((n, l) => n + Object.keys(errors[l].page).length + Object.keys(errors[l].blocks).length, 0);

  /* ── o'zgartirish ── */
  const patchContent = useCallback(
    (fn: (c: PageContent) => PageContent) => setDraft((d) => ({ ...d, [lang]: fn(d[lang]) })),
    [lang],
  );
  const setField = <K extends keyof PageContent>(k: K, v: PageContent[K]) => patchContent((c) => ({ ...c, [k]: v }));
  const setBlocks = (fn: (bs: Block[]) => Block[]) => patchContent((c) => ({ ...c, blocks: fn(c.blocks ?? []) }));
  const updateBlock = (id: string, next: Block) => setBlocks((bs) => bs.map((b) => (b.id === id ? next : b)));

  const addBlock = (type: string) => {
    const b = newBlock(type);
    const idx = blocks.findIndex((x) => x.id === sel);
    setBlocks((bs) => {
      const n = [...bs];
      n.splice(idx >= 0 ? idx + 1 : n.length, 0, b);
      return n;
    });
    setSel(b.id!);
    setAdding(false);
  };
  const moveBlock = (id: string, d: number) =>
    setBlocks((bs) => {
      const i = bs.findIndex((b) => b.id === id);
      const j = i + d;
      if (i < 0 || j < 0 || j >= bs.length) return bs;
      const n = [...bs];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const duplicateBlock = (id: string) => {
    const i = blocks.findIndex((b) => b.id === id);
    if (i < 0) return;
    const copy = { ...structuredClone(blocks[i]), id: newBlockId() };
    setBlocks((bs) => [...bs.slice(0, i + 1), copy, ...bs.slice(i + 1)]);
    setSel(copy.id);
  };
  const toggleHidden = (id: string) => setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, hidden: !b.hidden } : b)));
  const removeBlock = (id: string) => {
    const i = blocks.findIndex((b) => b.id === id);
    setBlocks((bs) => bs.filter((b) => b.id !== id));
    setSel(blocks[i + 1]?.id ?? blocks[i - 1]?.id ?? "page");
  };

  const copyFromUz = () => {
    const src = structuredClone(draft.uz);
    src.blocks = (src.blocks ?? []).map((b) => ({ ...b, id: newBlockId() }));
    setDraft((d) => ({ ...d, [lang]: src }));
    setSel("page");
    toast.success("UZ tuzilmasi nusxalandi", "Endi matnlarni tarjima qiling.");
  };

  /* ── server amallari ── */
  const applyState = (s: PageState) => {
    ref.current.version = s.version;
    setState(s);
  };
  const fail = (r: { code: string; message: string }) => {
    if (r.code === "CONFLICT") setConflict(r.message || "Sahifani boshqa foydalanuvchi o'zgartirdi.");
    else toast.error(r.message || "Xato");
  };

  const save = useCallback(
    async (silent = false): Promise<boolean> => {
      if (ref.current.busy) return false;
      setBusy("save");
      setConflict(null);
      try {
        const snapshot = ref.current.draft;
        const r = await props.onSave({ draft: snapshot, version: ref.current.version });
        if (!r.ok) {
          fail(r);
          return false;
        }
        applyState(r.data);
        setSaved(JSON.stringify(snapshot));
        if (!silent) toast.success("Qoralama saqlandi", canPublish ? "Saytda ko'rinishi uchun «E'lon qilish» ni bosing." : "Muharrir yoki administrator e'lon qilgach saytda ko'rinadi.");
        return true;
      } catch {
        toast.error("Server bilan aloqa uzildi");
        return false;
      } finally {
        setBusy(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.onSave, canPublish],
  );

  const publish = async () => {
    setPublishOpen(false);
    if (errorCount) {
      setShowErrors(true);
      toast.error(`${errorCount} ta xato bor`, "Qizil belgilangan maydonlarni to'ldiring.");
      return;
    }
    if (ref.current.dirty && !(await save(true))) return;
    setBusy("publish");
    try {
      const r = await props.onPublish({ version: ref.current.version, note: note.trim() || undefined });
      if (!r.ok) return fail(r);
      applyState(r.data);
      setNote("");
      toast.success("E'lon qilindi", "Sayt bir necha soniyada yangilanadi.");
    } catch {
      toast.error("Server bilan aloqa uzildi");
    } finally {
      setBusy(null);
    }
  };

  const simple = async (kind: "unpublish" | "archive") => {
    setBusy(kind);
    try {
      const r = await (kind === "unpublish" ? props.onUnpublish : props.onArchive)({ version: ref.current.version });
      if (!r.ok) return fail(r);
      applyState(r.data);
      toast.success(kind === "unpublish" ? "Sahifa saytdan olindi" : "Sahifa arxivlandi");
    } catch {
      toast.error("Server bilan aloqa uzildi");
    } finally {
      setBusy(null);
    }
  };

  const changePath = async (next: string) => {
    if (ref.current.dirty) return toast.error("Avval o'zgarishlarni saqlang");
    setBusy("path");
    try {
      const r = await props.onChangePath({ path: next, version: ref.current.version });
      if (!r.ok) return fail(r);
      applyState(r.data);
      setPath(r.data.path);
      toast.success("Yo'l o'zgartirildi", "Eski yo'lga havolalar (menyu, boshqa sahifalar) bo'lsa, ularni ham yangilang.");
    } catch {
      toast.error("Server bilan aloqa uzildi");
    } finally {
      setBusy(null);
    }
  };

  const openVersions = async () => {
    setVersionsOpen(true);
    setVersions(null);
    try {
      const r = await props.loadVersions();
      if (r.ok) setVersions(r.data);
      else {
        setVersions([]);
        toast.error(r.message);
      }
    } catch {
      setVersions([]);
      toast.error("Versiyalarni yuklab bo'lmadi");
    }
  };
  const restore = async (fromVersion: number) => {
    if (busy) return;
    setBusy("restore");
    try {
      const r = await props.onRestore({ fromVersion, version: ref.current.version });
      if (!r.ok) return fail(r);
      setDraft(r.data.draft);
      setSaved(JSON.stringify(r.data.draft));
      applyState({ version: r.data.version, status: r.data.status, hasPublished: r.data.hasPublished, hasUnpublishedChanges: r.data.hasUnpublishedChanges, publishedAt: r.data.publishedAt, updatedAt: r.data.updatedAt ?? new Date().toISOString() });
      setSel("page");
      setVersionsOpen(false);
      toast.success(`${fromVersion}-versiya qoralamaga tiklandi`, "Saytda ko'rinishi uchun e'lon qiling.");
    } catch {
      toast.error("Server bilan aloqa uzildi");
    } finally {
      setBusy(null);
    }
  };

  /* ── klaviatura va saqlanmagan o'zgarishlar ── */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canEdit && ref.current.dirty) void save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save, canEdit]);

  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => e.preventDefault();
    // Admin ichidagi havolalar (Next Link) ham ogohlantiriladi.
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      if (!window.confirm("Saqlanmagan o'zgarishlar bor. Sahifadan chiqilsinmi?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  /* ── ko'rinish ── */
  const selBlock = blocks.find((b) => b.id === sel);
  const selDef = selBlock ? BLOCK_MAP[selBlock.type] : null;
  const st = STATUS[state.status];
  const pageErr = showErrors ? errors[lang].page : {};
  const langFilled = (l: Lang) => !isEmptyContent(draft[l]);
  const langHasErr = (l: Lang) => Object.keys(errors[l].page).length + Object.keys(errors[l].blocks).length > 0;
  const live = state.status === "published";

  return (
    <OriginCtx.Provider value={siteOrigin}>
      <div className="flex flex-col gap-3">
        {/* Holat paneli */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 shadow-xs">
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{draft.uz.title || "(sarlavhasiz)"}</span>
            <span className="truncate font-mono text-xs text-subtle">{path}</span>
          </div>
          <Badge tone={st.tone} dot>
            {st.label}
          </Badge>
          {live && (state.hasUnpublishedChanges || dirty) && <Badge tone="warning">E&apos;lon qilinmagan o&apos;zgarish bor</Badge>}
          {dirty && <Badge tone="warning">Saqlanmagan</Badge>}
          <span className="text-xs text-subtle">{busy === "save" ? "Saqlanmoqda…" : state.updatedAt ? `Saqlangan: ${new Date(state.updatedAt).toLocaleString("uz-UZ")}` : ""}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" iconLeft="history" onClick={openVersions}>
              Versiyalar
            </Button>
            <a
              href={siteUrl(siteOrigin, lang, path)}
              target="_blank"
              rel="noopener noreferrer"
              title={live ? "Saytdagi e'lon qilingan ko'rinish" : "Sahifa hali e'lon qilinmagan — saytda 404 bo'ladi"}
              className="inline-flex h-[var(--mk-h-sm)] items-center gap-1 rounded-md border border-line-strong px-2.5 text-sm hover:bg-hover"
            >
              Saytda ko&apos;rish ↗
            </a>
            {canEdit && (
              <Button size="sm" onClick={() => void save()} loading={busy === "save"} disabled={!dirty || !!busy} title="⌘S / Ctrl+S">
                Qoralamani saqlash
              </Button>
            )}
            {canPublish && canEdit && (
              <Button size="sm" variant="primary" onClick={() => setPublishOpen(true)} loading={busy === "publish"} disabled={!!busy || (live && !dirty && !state.hasUnpublishedChanges)}>
                E&apos;lon qilish
              </Button>
            )}
            {canPublish && live && path !== "/" && (
              <Button size="sm" variant="ghost" onClick={() => setConfirm("unpublish")} disabled={!!busy}>
                E&apos;londan olish
              </Button>
            )}
            {canPublish && state.status !== "archived" && path !== "/" && (
              <Button size="sm" variant="ghost" onClick={() => setConfirm("archive")} disabled={!!busy}>
                Arxivlash
              </Button>
            )}
          </div>
        </div>

        {conflict && (
          <Alert
            tone="danger"
            title={`Ziddiyat: ${conflict}`}
            action={
              <Button size="sm" onClick={() => window.location.reload()}>
                Sahifani yangilash
              </Button>
            }
          >
            Sahifani boshqa foydalanuvchi o&apos;zgartirgan. Yangilashdan oldin kerakli matnlarni nusxalab oling.
          </Alert>
        )}
        {!canEdit && <Alert tone="info">Sizda faqat ko&apos;rish huquqi bor.</Alert>}
        {canEdit && !canPublish && <Alert tone="info">Qoralamani saqlashingiz mumkin. Saytda chiqishi uchun muharrir yoki administrator e&apos;lon qiladi.</Alert>}
        {showErrors && errorCount > 0 && (
          <Alert tone="warning" title={`${errorCount} ta xato`}>
            {LANGS.filter(langHasErr)
              .map((l) => l.toUpperCase())
              .join(", ")}{" "}
            tab(lar)ida to&apos;ldirilmagan majburiy maydonlar bor.
          </Alert>
        )}

        {/* Til tablari */}
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Til" className="inline-flex rounded-full border border-line bg-surface-2 p-0.5">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={lang === l}
                onClick={() => {
                  setLang(l);
                  setSel("page");
                }}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold uppercase", lang === l ? "bg-surface shadow-xs" : "text-muted")}
                title={LANG_LABEL[l] + (langFilled(l) ? "" : " — bo'sh (saytda o'zbekcha ko'rsatiladi)")}
              >
                {l}
                <span className={cn("size-1.5 rounded-full", showErrors && langHasErr(l) ? "bg-danger" : langFilled(l) ? "bg-success" : "bg-line-strong")} />
              </button>
            ))}
          </div>
          {lang !== "uz" && canEdit && (
            <Button size="sm" variant="secondary" iconLeft="copy" onClick={() => (langFilled(lang) ? setConfirm("copy") : copyFromUz())}>
              UZ dan tuzilmani nusxalash
            </Button>
          )}
          {lang !== "uz" && !langFilled(lang) && <span className="text-xs text-subtle">Bu til bo&apos;sh — saytda o&apos;zbekcha matn ko&apos;rsatiladi.</span>}
        </div>

        <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Chap: bo'limlar va bloklar */}
          <aside className="flex flex-col gap-1 self-start rounded-lg border border-line bg-surface p-2">
            {(
              [
                ["page", "Sahifa ma'lumotlari", "◉"],
                ["nav", "Yon menyu", "☰"],
                ["html", "HTML matn", "‹›"],
                ["seo", "SEO", "⌕"],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSel(id)}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                  sel === id ? "bg-selected font-medium" : "hover:bg-hover",
                  id === "page" && showErrors && Object.keys(errors[lang].page).some((k) => !k.startsWith("nav.")) && "text-danger-fg",
                  id === "nav" && showErrors && Object.keys(errors[lang].page).some((k) => k.startsWith("nav.")) && "text-danger-fg",
                )}
              >
                <span className="grid size-6 place-items-center rounded bg-surface-2 text-xs">{icon}</span>
                {label}
                {id === "nav" && content.nav && <span className="ml-auto text-xs text-subtle">{content.nav.items.length}</span>}
                {id === "html" && content.html.trim() && <span className="ml-auto text-xs text-subtle">bor</span>}
              </button>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-line px-1 pt-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Bloklar ({blocks.length})</span>
              {canEdit && (
                <Button size="xs" variant="soft" iconLeft="plus" onClick={() => setAdding(true)}>
                  Qo&apos;shish
                </Button>
              )}
            </div>
            <ul className="flex flex-col gap-0.5" aria-label="Bloklar">
              {blocks.map((b, i) => {
                const def = BLOCK_MAP[b.type];
                const err = showErrors && errors[lang].blocks[b.id ?? ""];
                return (
                  <li
                    key={b.id}
                    className={cn(
                      "group flex items-center gap-1 rounded-md border px-1.5 py-1 text-sm",
                      sel === b.id ? "border-primary bg-selected" : "border-transparent hover:bg-hover",
                      b.hidden && "opacity-55",
                      err && "border-danger",
                    )}
                  >
                    <button type="button" onClick={() => setSel(b.id!)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <span className="grid size-6 shrink-0 place-items-center rounded bg-surface-2 text-xs">{def?.icon ?? "?"}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {def?.label ?? b.type}
                          {b.hidden ? " · yashirin" : ""}
                        </span>
                        <span className="block truncate text-xs text-subtle">{def?.summary(b) || "—"}</span>
                      </span>
                    </button>
                    {canEdit && (
                      <span className="flex shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                        <IconButton icon="arrowUp" label="Yuqoriga" size="xs" variant="ghost" disabled={i === 0} onClick={() => moveBlock(b.id!, -1)} />
                        <IconButton icon="arrowDown" label="Pastga" size="xs" variant="ghost" disabled={i === blocks.length - 1} onClick={() => moveBlock(b.id!, 1)} />
                      </span>
                    )}
                  </li>
                );
              })}
              {blocks.length === 0 && <li className="px-2 py-6 text-center text-xs text-subtle">Bloklar yo&apos;q. Sahifa HTML matni ko&apos;rsatiladi.</li>}
            </ul>
          </aside>

          {/* O'ng: tanlangan bo'lim muharriri */}
          <section className="min-w-0 rounded-lg border border-line bg-surface p-4">
            <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-4">
              {sel === "page" && (
                <>
                  <h2 className="text-base font-semibold">Sahifa ma&apos;lumotlari · {lang.toUpperCase()}</h2>
                  <FieldRow label="Sarlavha" required={lang === "uz" || langFilled(lang)} error={pageErr.title}>
                    <Input value={content.title} onChange={(e) => setField("title", e.target.value)} maxLength={500} />
                  </FieldRow>
                  <FieldRow label="Lead (kirish matni)" hint="Sarlavha ostida va qidiruv tavsifida ko'rinadi.">
                    <Textarea rows={3} value={content.lead} onChange={(e) => setField("lead", e.target.value)} />
                  </FieldRow>
                  <FieldRow label="Tavsif (desc)" hint="Lead bo'sh bo'lsa meta tavsif sifatida ishlatiladi.">
                    <Textarea rows={2} value={content.desc} onChange={(e) => setField("desc", e.target.value)} />
                  </FieldRow>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FieldRow label="Teg (ustki yorliq)">
                      <Input value={content.tag} onChange={(e) => setField("tag", e.target.value)} />
                    </FieldRow>
                    <FieldRow label="Sana (matn)" hint="Masalan: 5-iyun, 2026">
                      <Input value={content.date} onChange={(e) => setField("date", e.target.value)} />
                    </FieldRow>
                  </div>
                  {lang === "uz" && canEdit && <PathEditor path={path} busy={busy === "path"} onSubmit={changePath} />}
                </>
              )}

              {sel === "nav" && <NavEditor nav={content.nav} errors={pageErr} onChange={(nav) => setField("nav", nav)} />}

              {sel === "html" && (
                <>
                  <h2 className="text-base font-semibold">HTML matn · {lang.toUpperCase()}</h2>
                  <p className="text-sm text-muted">Sahifada bloklar bo&apos;lmasa (yoki faqat hero bo&apos;lsa) shu matn ko&apos;rsatiladi. Saqlashda server xavfsiz teglargacha tozalaydi.</p>
                  <HtmlInput key={`${lang}:html`} value={content.html} disabled={!canEdit} onChange={(v) => setField("html", v)} rows={18} />
                </>
              )}

              {sel === "seo" && <SeoEditor seo={content.seo} fallbackTitle={content.title} fallbackDesc={content.lead || content.desc} onChange={(seo) => setField("seo", seo)} />}

              {selBlock && (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold">
                        {selDef?.icon} {selDef?.label ?? selBlock.type}
                      </h2>
                      {selDef && <p className="text-sm text-muted">{selDef.description}</p>}
                    </div>
                    {canEdit && (
                      <div className="flex gap-1">
                        <IconButton icon="arrowUp" label="Yuqoriga" size="sm" variant="ghost" onClick={() => moveBlock(selBlock.id!, -1)} />
                        <IconButton icon="arrowDown" label="Pastga" size="sm" variant="ghost" onClick={() => moveBlock(selBlock.id!, 1)} />
                        <IconButton icon="copy" label="Nusxalash" size="sm" variant="ghost" onClick={() => duplicateBlock(selBlock.id!)} />
                        <IconButton icon="eye" label={selBlock.hidden ? "Ko'rsatish" : "Yashirish"} size="sm" variant={selBlock.hidden ? "soft" : "ghost"} onClick={() => toggleHidden(selBlock.id!)} />
                        <IconButton icon="trash" label="O'chirish" size="sm" variant="danger-ghost" onClick={() => setConfirm({ del: selBlock.id! })} />
                      </div>
                    )}
                  </div>
                  {selBlock.hidden && <Alert tone="info">Blok yashirin — saytda ko&apos;rinmaydi.</Alert>}
                  {selDef ? (
                    selDef.fields.length ? (
                      <Fields
                        key={`${lang}:${selBlock.id}`}
                        defs={selDef.fields}
                        value={selBlock}
                        errors={showErrors ? errors[lang].blocks[selBlock.id ?? ""] ?? {} : {}}
                        prefix=""
                        disabled={!canEdit}
                        onChange={(v) => updateBlock(selBlock.id!, { ...selBlock, ...v })}
                      />
                    ) : (
                      <p className="text-sm text-muted">Bu blokda sozlanadigan maydon yo&apos;q — ma&apos;lumot saytning o&apos;zidan olinadi.</p>
                    )
                  ) : (
                    <Alert tone="warning">Noma&apos;lum blok turi: {selBlock.type}. Uni o&apos;chirish yoki yashirish mumkin.</Alert>
                  )}
                </>
              )}
            </fieldset>
          </section>
        </div>

        {/* Blok palitrasi */}
        <Drawer open={adding} onClose={() => setAdding(false)} title="Blok qo'shish" description="Tanlangan blokdan keyin qo'shiladi." size="md">
          {BLOCK_GROUPS.map((g) => (
            <div key={g} className="mb-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{g}</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {BLOCKS.filter((b) => b.group === g).map((b) => (
                  <button
                    key={b.type}
                    type="button"
                    onClick={() => addBlock(b.type)}
                    className="flex items-start gap-2 rounded-md border border-line p-2 text-left text-sm hover:border-primary hover:bg-hover"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded bg-surface-2">{b.icon}</span>
                    <span>
                      <span className="block font-medium">{b.label}</span>
                      <span className="block text-xs text-subtle">{b.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </Drawer>

        {/* Versiyalar */}
        <Drawer open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Versiyalar" description="Har bir e'lon qilish versiya sifatida saqlanadi. Tiklash qoralamaga ko'chiradi." size="sm">
          {versions === null ? (
            <p className="text-sm text-subtle">Yuklanmoqda…</p>
          ) : versions.length === 0 ? (
            <p className="text-sm text-subtle">Hali versiya yo&apos;q (sahifa e&apos;lon qilinmagan).</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {versions.map((v) => (
                <li key={v.version} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <b>#{v.version}</b>
                      <span className="tabular-nums text-muted">{new Date(v.createdAt).toLocaleString("uz-UZ")}</span>
                    </div>
                    {v.note && <p className="truncate text-xs text-subtle">{v.note}</p>}
                  </div>
                  {canEdit && (
                    <Button size="xs" onClick={() => void restore(v.version)} disabled={dirty} title={dirty ? "Avval o'zgarishlarni saqlang" : "Qoralamaga tiklash"}>
                      Tiklash
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Drawer>

        {/* E'lon qilish */}
        <Modal
          open={publishOpen}
          onClose={() => setPublishOpen(false)}
          title="Sahifani e'lon qilish"
          description={`${path} — joriy qoralama (uch til) saytga chiqadi.`}
          footer={
            <>
              <Button onClick={() => setPublishOpen(false)}>Bekor qilish</Button>
              <Button variant="primary" onClick={() => void publish()}>
                {dirty ? "Saqlash va e'lon qilish" : "E'lon qilish"}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <ul className="flex flex-col gap-1">
              {LANGS.map((l) => (
                <li key={l}>
                  <b>{l.toUpperCase()}</b>: {langFilled(l) ? `${(draft[l].blocks ?? []).filter((b) => !b.hidden).length} ta ko'rinadigan blok` : "bo'sh — o'zbekcha ko'rsatiladi"}
                </li>
              ))}
            </ul>
            {errorCount > 0 && <Alert tone="warning">{errorCount} ta to&apos;ldirilmagan majburiy maydon bor — e&apos;lon qilinmaydi.</Alert>}
            <FieldRow label="Izoh (ixtiyoriy)" hint="Versiyalar ro'yxatida ko'rinadi.">
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </FieldRow>
          </div>
        </Modal>

        <ConfirmDialog
          open={confirm === "unpublish"}
          onClose={() => setConfirm(null)}
          onConfirm={() => simple("unpublish")}
          title="E'londan olish"
          description="Sahifa saytdan olinadi (404). Qoralama va versiyalar saqlanadi."
          confirmLabel="E'londan olish"
        />
        <ConfirmDialog
          open={confirm === "archive"}
          onClose={() => setConfirm(null)}
          onConfirm={() => simple("archive")}
          title="Arxivlash"
          description="Sahifa saytdan olinadi va arxiv holatiga o'tadi."
          confirmLabel="Arxivlash"
        />
        <ConfirmDialog
          open={confirm === "copy"}
          onClose={() => setConfirm(null)}
          onConfirm={() => copyFromUz()}
          title={`${lang.toUpperCase()} matnlari almashtirilsinmi?`}
          description="Bu tildagi barcha maydonlar va bloklar o'zbekcha nusxa bilan almashtiriladi (saqlamaguningizcha qaytarish mumkin: sahifani yangilang)."
          confirmLabel="Ustidan yozish"
        />
        <ConfirmDialog
          open={typeof confirm === "object" && confirm !== null}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm && typeof confirm === "object") removeBlock(confirm.del);
          }}
          title="Blokni o'chirish"
          description={`"${BLOCK_MAP[blocks.find((b) => confirm && typeof confirm === "object" && b.id === confirm.del)?.type ?? ""]?.label ?? "Blok"}" o'chiriladi (saqlamaguningizcha qaytarish mumkin).`}
          confirmLabel="O'chirish"
        />
      </div>
    </OriginCtx.Provider>
  );
}

/* ───────── Sahifa bo'limlari ───────── */

function PathEditor({ path, busy, onSubmit }: { path: string; busy: boolean; onSubmit: (p: string) => void }) {
  const [v, setV] = useState(path);
  useEffect(() => setV(path), [path]);
  return (
    <FieldRow label="Yo'l (URL)" hint="Faqat kichik lotin harflari, raqam, '-', '_'. /pages/... yoki /faculties/... bilan boshlanadi.">
      <div className="flex gap-2">
        <Input value={v} onChange={(e) => setV(e.target.value)} className="font-mono" disabled={path === "/"} />
        <Button onClick={() => onSubmit(v.trim().toLowerCase())} loading={busy} disabled={path === "/" || v.trim() === path}>
          O&apos;zgartirish
        </Button>
      </div>
    </FieldRow>
  );
}

function NavEditor({ nav, errors, onChange }: { nav: PageContent["nav"]; errors: Record<string, string>; onChange: (n: PageContent["nav"]) => void }) {
  if (!nav)
    return (
      <div className="flex flex-col items-start gap-3">
        <h2 className="text-base font-semibold">Yon menyu</h2>
        <p className="text-sm text-muted">Sahifa yonida bo&apos;lim sahifalari ro&apos;yxati (masalan &quot;Universitet&quot; bo&apos;limi). Hozir yo&apos;q.</p>
        <Button iconLeft="plus" onClick={() => onChange({ title: "", items: [{ href: "", label: "" }] })}>
          Yon menyu qo&apos;shish
        </Button>
      </div>
    );
  const setItem = (i: number, patch: Partial<{ href: string; label: string }>) => onChange({ ...nav, items: nav.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= nav.items.length) return;
    const items = [...nav.items];
    [items[i], items[j]] = [items[j], items[i]];
    onChange({ ...nav, items });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Yon menyu</h2>
        <Button size="sm" variant="danger-ghost" onClick={() => onChange(null)}>
          Yon menyuni olib tashlash
        </Button>
      </div>
      <FieldRow label="Menyu sarlavhasi">
        <Input value={nav.title} onChange={(e) => onChange({ ...nav, title: e.target.value })} />
      </FieldRow>
      <ol className="flex flex-col gap-2">
        {nav.items.map((it, i) => (
          <li key={i} className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input aria-label="Nomi" placeholder="Nomi" value={it.label} aria-invalid={!!errors[`nav.${i}.label`]} onChange={(e) => setItem(i, { label: e.target.value })} />
            <Input aria-label="Havola" placeholder="/pages/..." className="font-mono" value={it.href} aria-invalid={!!errors[`nav.${i}.href`]} onChange={(e) => setItem(i, { href: e.target.value })} />
            <span className="flex">
              <IconButton icon="arrowUp" label="Yuqoriga" size="sm" variant="ghost" onClick={() => move(i, -1)} />
              <IconButton icon="arrowDown" label="Pastga" size="sm" variant="ghost" onClick={() => move(i, 1)} />
              <IconButton icon="trash" label="O'chirish" size="sm" variant="danger-ghost" onClick={() => onChange({ ...nav, items: nav.items.filter((_, j) => j !== i) })} />
            </span>
            {(errors[`nav.${i}.label`] || errors[`nav.${i}.href`]) && <p className="col-span-3 text-xs text-danger-fg">{errors[`nav.${i}.label`] ?? errors[`nav.${i}.href`]}</p>}
          </li>
        ))}
      </ol>
      <Button size="sm" iconLeft="plus" className="self-start" onClick={() => onChange({ ...nav, items: [...nav.items, { href: "", label: "" }] })}>
        Havola qo&apos;shish
      </Button>
      <p className="text-xs text-subtle">Ichki havolalar prefikssiz yoziladi (/pages/about) — sayt ularni RU/EN uchun o&apos;zi moslaydi.</p>
    </div>
  );
}

function SeoEditor({ seo, fallbackTitle, fallbackDesc, onChange }: { seo: PageContent["seo"]; fallbackTitle: string; fallbackDesc: string; onChange: (s: PageContent["seo"]) => void }) {
  const v = seo ?? {};
  const set = (patch: Partial<NonNullable<PageContent["seo"]>>) => onChange({ ...v, ...patch });
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold">SEO</h2>
      <FieldRow label="SEO sarlavha" hint={`Bo'sh bo'lsa: "${fallbackTitle || "sahifa sarlavhasi"} — NavDU"`} labelAside={<span className="text-xs text-subtle">{(v.title ?? "").length}/60</span>}>
        <Input value={v.title ?? ""} onChange={(e) => set({ title: e.target.value })} maxLength={300} />
      </FieldRow>
      <FieldRow label="SEO tavsif" hint={fallbackDesc ? `Bo'sh bo'lsa lead ishlatiladi.` : undefined} labelAside={<span className="text-xs text-subtle">{(v.description ?? "").length}/160</span>}>
        <Textarea rows={3} value={v.description ?? ""} onChange={(e) => set({ description: e.target.value })} maxLength={1000} />
      </FieldRow>
      <FieldRow label="Ijtimoiy tarmoq surati (og:image)">
        <ImageInput value={v.ogImage ?? ""} onChange={(x) => set({ ogImage: x || null })} />
      </FieldRow>
      <Switch checked={!!v.noindex} onCheckedChange={(c) => set({ noindex: c })} label="Qidiruv tizimlaridan yashirish (noindex)" description="Sahifa saytda ochiladi, lekin Google/Yandex indekslamaydi va sitemap'ga kirmaydi." />
    </div>
  );
}

/* ───────── Maydon muharrirlari ───────── */

type Obj = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

function Fields({ defs, value, errors, prefix, disabled, onChange }: { defs: FieldDef[]; value: Obj; errors: Record<string, string>; prefix: string; disabled?: boolean; onChange: (patch: Obj) => void }) {
  return (
    <div className="flex flex-col gap-4">
      {defs.map((d) => (
        <FieldEditor key={d.name} def={d} value={value[d.name]} errors={errors} path={`${prefix}${d.name}`} disabled={disabled} onChange={(v) => onChange({ [d.name]: v })} onPatch={onChange} sibling={value} />
      ))}
    </div>
  );
}

function FieldEditor({ def, value, errors, path, disabled, onChange, onPatch, sibling }: { def: FieldDef; value: unknown; errors: Record<string, string>; path: string; disabled?: boolean; onChange: (v: unknown) => void; onPatch: (patch: Obj) => void; sibling: Obj }) {
  const err = errors[path];
  const req = "required" in def && def.required;
  switch (def.kind) {
    case "text":
    case "href":
      return (
        <FieldRow label={def.label} required={req} error={err} hint={def.help}>
          <Input value={str(value)} placeholder={def.placeholder ?? (def.kind === "href" ? "/pages/... , https://... yoki #langar" : undefined)} className={def.kind === "href" ? "font-mono" : undefined} onChange={(e) => onChange(e.target.value)} />
        </FieldRow>
      );
    case "textarea":
      return (
        <FieldRow label={def.label} required={req} error={err} hint={def.help}>
          <Textarea rows={3} value={str(value)} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} />
        </FieldRow>
      );
    case "html":
      return (
        <FieldRow label={def.label} required={req} error={err} hint={def.help ?? "HTML: <p>, <ul>, <a href>, <strong>, <table>… Saqlashda xavfsiz teglargacha tozalanadi."}>
          <HtmlInput value={str(value)} disabled={disabled} onChange={(v) => onChange(v)} />
        </FieldRow>
      );
    case "number":
      return (
        <FieldRow label={def.label} required={req} error={err} hint={def.help}>
          <Input type="number" value={value == null ? "" : String(value)} min={def.min} max={def.max} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
        </FieldRow>
      );
    case "select":
      return (
        <FieldRow label={def.label} error={err} hint={def.help}>
          <Select value={value == null ? "" : String(value)} options={def.options} placeholder="—" onChange={(e) => onChange(def.name === "columns" ? Number(e.target.value) || undefined : e.target.value)} />
        </FieldRow>
      );
    case "icon":
      return (
        <FieldRow label={def.label} error={err} hint="lucide.dev ikonkasi (saytda ko'rinadi)">
          <Select
            value={str(value)}
            placeholder="— (standart: sparkles)"
            options={[...new Set([...(str(value) ? [str(value)] : []), ...ICONS])].map((i) => ({ value: i, label: i }))}
            onChange={(e) => onChange(e.target.value)}
          />
        </FieldRow>
      );
    case "image":
      return (
        <FieldRow label={def.label} required={req} error={err} hint={def.help}>
          <ImageInput value={str(value)} onChange={(v) => onChange(v || (req ? "" : null))} invalid={!!err} />
        </FieldRow>
      );
    case "link": {
      const link = value && typeof value === "object" ? (value as { label?: string; href?: string }) : null;
      return (
        <div className="flex flex-col gap-2 rounded-md border border-line p-3">
          <Switch checked={!!link} onCheckedChange={(c) => onChange(c ? { label: "", href: "" } : null)} label={def.label} />
          {link && (
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldRow label="Tugma matni" required error={errors[`${path}.label`]}>
                <Input value={link.label ?? ""} onChange={(e) => onChange({ ...link, label: e.target.value })} />
              </FieldRow>
              <FieldRow label="Havola" required error={errors[`${path}.href`]}>
                <Input value={link.href ?? ""} className="font-mono" placeholder="/pages/... yoki https://" onChange={(e) => onChange({ ...link, href: e.target.value })} />
              </FieldRow>
            </div>
          )}
        </div>
      );
    }
    case "strings":
      return (
        <StringsEditor
          def={def}
          value={Array.isArray(value) ? value.map(str) : []}
          onChange={onChange}
          onRemoveCol={
            def.name === "headers" && Array.isArray(sibling.rows)
              ? (colIdx, nextHeaders) => {
                  const nextRows = (sibling.rows as unknown[][]).map((r) => (Array.isArray(r) ? r.filter((_, j) => j !== colIdx) : []));
                  onPatch({ [def.name]: nextHeaders, rows: nextRows });
                }
              : undefined
          }
          error={err}
        />
      );
    case "matrix": {
      const cols = Math.max(1, Array.isArray(sibling[def.columnsFrom]) ? (sibling[def.columnsFrom] as unknown[]).length : 1);
      return <MatrixEditor label={def.label} cols={cols} headers={Array.isArray(sibling[def.columnsFrom]) ? (sibling[def.columnsFrom] as unknown[]).map(str) : []} value={Array.isArray(value) ? (value as unknown[][]).map((r) => (Array.isArray(r) ? r.map(str) : [])) : []} onChange={onChange} />;
    }
    case "list":
      return <ListEditor def={def} value={Array.isArray(value) ? (value as Obj[]) : []} errors={errors} path={path} disabled={disabled} onChange={onChange} />;
  }
}

function ListEditor({ def, value, errors, path, disabled, onChange }: { def: Extract<FieldDef, { kind: "list" }>; value: Obj[]; errors: Record<string, string>; path: string; disabled?: boolean; onChange: (v: Obj[]) => void }) {
  const [open, setOpen] = useState<number | null>(value.length ? 0 : null);
  const blank = () => Object.fromEntries(def.item.map((f) => [f.name, f.kind === "image" ? null : f.kind === "number" ? undefined : ""])) as Obj;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const n = [...value];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
    setOpen(j);
  };
  const itemHasErr = (i: number) => Object.keys(errors).some((k) => k.startsWith(`${path}.${i}.`));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {def.label} <span className="text-subtle">({value.length})</span>
        </span>
        <Button
          size="xs"
          variant="soft"
          iconLeft="plus"
          onClick={() => {
            onChange([...value, blank()]);
            setOpen(value.length);
          }}
        >
          {def.itemLabel}
        </Button>
      </div>
      {errors[path] && <p className="text-xs text-danger-fg">{errors[path]}</p>}
      <ol className="flex flex-col gap-1.5">
        {value.map((it, i) => (
          <li key={i} className={cn("rounded-md border", itemHasErr(i) ? "border-danger" : "border-line")}>
            <div className="flex items-center gap-1 px-2 py-1">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span className="text-xs text-subtle">{open === i ? "▾" : "▸"}</span>
                <span className="text-xs tabular-nums text-subtle">{i + 1}.</span>
                <span className="truncate">{def.itemSummary?.(it) || `${def.itemLabel} ${i + 1}`}</span>
              </button>
              <IconButton icon="arrowUp" label="Yuqoriga" size="xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton icon="arrowDown" label="Pastga" size="xs" variant="ghost" disabled={i === value.length - 1} onClick={() => move(i, 1)} />
              <IconButton
                icon="copy"
                label="Nusxalash"
                size="xs"
                variant="ghost"
                onClick={() => {
                  onChange([...value.slice(0, i + 1), structuredClone(it), ...value.slice(i + 1)]);
                  setOpen(i + 1);
                }}
              />
              <IconButton icon="trash" label="O'chirish" size="xs" variant="danger-ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} />
            </div>
            {open === i && (
              <div className="border-t border-line p-3">
                <Fields defs={def.item} value={it} errors={errors} prefix={`${path}.${i}.`} disabled={disabled} onChange={(patch) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)))} />
              </div>
            )}
          </li>
        ))}
      </ol>
      {value.length === 0 && <p className="text-xs text-subtle">Hali yo&apos;q.</p>}
    </div>
  );
}

function StringsEditor({ def, value, onChange, onRemoveCol, error }: { def: Extract<FieldDef, { kind: "strings" }>; value: string[]; onChange: (v: string[]) => void; onRemoveCol?: (index: number, next: string[]) => void; error?: string }) {
  return (
    <FieldRow label={def.label} error={error} hint="Ustun qo'shilsa yoki o'chirilsa, qatorlar ham moslanadi.">
      <div className="flex flex-col gap-1.5">
        {value.map((h, i) => (
          <div key={i} className="flex gap-1">
            <Input aria-label={`${def.itemLabel} ${i + 1}`} value={h} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
            <IconButton
              icon="trash"
              label="O'chirish"
              size="sm"
              variant="danger-ghost"
              onClick={() => {
                const next = value.filter((_, j) => j !== i);
                if (onRemoveCol) onRemoveCol(i, next);
                else onChange(next);
              }}
            />
          </div>
        ))}
        <Button size="xs" variant="soft" iconLeft="plus" className="self-start" onClick={() => onChange([...value, ""])}>
          {def.itemLabel}
        </Button>
      </div>
    </FieldRow>
  );
}

function MatrixEditor({ label, cols, headers, value, onChange }: { label: string; cols: number; headers: string[]; value: string[][]; onChange: (v: string[][]) => void }) {
  const rows = value.map((r) => Array.from({ length: Math.max(cols, r.length) }, (_, j) => r[j] ?? ""));
  const set = (i: number, j: number, v: string) => onChange(rows.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)).map((r) => r.slice(0, Math.max(cols, 1))));
  const move = (i: number, d: number) => {
    const k = i + d;
    if (k < 0 || k >= rows.length) return;
    const n = [...rows];
    [n[i], n[k]] = [n[k], n[i]];
    onChange(n);
  };
  const paste = (text: string) => {
    // Excel/Word'dan nusxa: qatorlar \n, ustunlar \t
    const parsed = text
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => l.split("\t").slice(0, cols));
    if (parsed.length > 1 || (parsed.length === 1 && text.includes("\t"))) {
      onChange([...rows, ...parsed.map((r) => Array.from({ length: cols }, (_, j) => r[j] ?? ""))]);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {label} <span className="text-subtle">({rows.length})</span>
        </span>
        <Button size="xs" variant="soft" iconLeft="plus" onClick={() => onChange([...rows, Array(cols).fill("")])}>
          Qator
        </Button>
      </div>
      <div className="overflow-x-auto rounded-md border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-2">
            <tr>
              <th className="w-8" />
              {Array.from({ length: cols }, (_, j) => (
                <th key={j} className="px-2 py-1 text-left text-xs font-medium text-muted">
                  {headers[j] || `${j + 1}-ustun`}
                </th>
              ))}
              <th className="w-24" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                <td className="px-1 text-center text-xs tabular-nums text-subtle">{i + 1}</td>
                {r.slice(0, cols).map((c, j) => (
                  <td key={j} className="p-1 align-top">
                    <Textarea rows={1} autoGrow value={c} aria-label={`${i + 1}-qator, ${headers[j] || j + 1}`} onChange={(e) => set(i, j, e.target.value)} className="min-w-32" />
                  </td>
                ))}
                <td className="whitespace-nowrap p-1">
                  <IconButton icon="arrowUp" label="Yuqoriga" size="xs" variant="ghost" onClick={() => move(i, -1)} />
                  <IconButton icon="arrowDown" label="Pastga" size="xs" variant="ghost" onClick={() => move(i, 1)} />
                  <IconButton icon="trash" label="O'chirish" size="xs" variant="danger-ghost" onClick={() => onChange(rows.filter((_, k) => k !== i))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Textarea rows={2} placeholder="Excel'dan nusxalangan jadvalni shu yerga qo'ying — qatorlar qo'shiladi" value="" onChange={() => {}} onPaste={(e) => {
        e.preventDefault();
        paste(e.clipboardData.getData("text"));
      }} />
    </div>
  );
}

/** HTML textarea + xavfsiz ko'rinish (sandbox iframe — skriptlar ishlamaydi). */
/** Sahifa va blok matnlari: vizual muharrir (CKEditor uslubida) + "HTML kod" rejimi. */
function HtmlInput({ value, onChange, disabled, rows = 8 }: { value: string; onChange: (v: string) => void; disabled?: boolean; rows?: number }) {
  return <RichTextEditor value={value} onChange={onChange} disabled={disabled} minHeight={Math.max(160, rows * 22)} />;
}

/** Surat maydoni: ko'rinish (sayt manzili orqali) + kutubxonadan tanlash/yuklash + qo'lda yo'l. */
function ImageInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const origin = useContext(OriginCtx);
  return (
    <div className="flex items-center gap-2">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={assetUrl(origin, value)} alt="" className="size-12 shrink-0 rounded border border-line object-cover" />
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="grid size-12 shrink-0 place-items-center rounded border border-dashed border-line-strong text-[10px] text-subtle hover:border-primary">
          + surat
        </button>
      )}
      <Input value={value} aria-invalid={invalid || undefined} placeholder="/img/... yoki /uploads/..." className="min-w-0 flex-1 font-mono" onChange={(e) => onChange(e.target.value)} />
      <Button size="sm" onClick={() => setOpen(true)}>
        Tanlash
      </Button>
      {value && <IconButton icon="x" label="Olib tashlash" size="sm" variant="ghost" onClick={() => onChange("")} />}
      <MediaPickerDialog open={open} onClose={() => setOpen(false)} onPick={(p) => p[0] && onChange(p[0])} />
    </div>
  );
}
