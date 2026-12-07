"use client";
/**
 * Vizual matn muharriri (CKEditor uslubida) — TipTap (MIT) asosida.
 * - Asboblar paneli: sarlavhalar, qalin/kursiv/tagiga chizilgan/o'chirilgan, havola, ro'yxatlar, iqtibos,
 *   tekislash, jadval, rasm (media kutubxonasidan), chiziq, bekor qilish/qaytarish, formatni tozalash.
 * - "HTML kod" rejimi: xom HTML'ni tahrirlash.
 * - Mavjud kontent buzilmaydi: `class` atributlari saqlanadi; muharrir qo'llamaydigan teglar (div, iframe, span …)
 *   bo'lsa matn avtomatik "HTML kod" rejimida ochiladi. Shunchaki ochish qiymatni o'zgartirmaydi
 *   (onChange faqat foydalanuvchi tahririda chaqiriladi).
 * Saqlashda server baribir sanitize qiladi (security/sanitize.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import Image from "@tiptap/extension-image";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { MediaPickerDialog } from "./MediaPicker";
import "./rich-text.css";

/** Mavjud HTML'dagi `class` (masalan <p class="links">) tahrirda yo'qolmasin. */
const KeepClass = Extension.create({
  name: "keepClass",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading", "bulletList", "orderedList", "listItem", "blockquote", "table", "tableCell", "tableHeader", "image", "link"],
        attributes: {
          class: {
            default: null,
            parseHTML: (el) => el.getAttribute("class"),
            renderHTML: (attrs) => (attrs.class ? { class: attrs.class } : {}),
          },
        },
      },
    ];
  },
});

/** Vizual rejim to'liq ko'rsata oladigan teglar (qolganlari bo'lsa — HTML kod rejimi). */
const SUPPORTED = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "strike", "del", "a", "ul", "ol", "li",
  "blockquote", "img", "table", "thead", "tbody", "tr", "th", "td", "hr", "br", "code", "pre",
]);

/** HTML'da vizual muharrir qo'llamaydigan teglar ro'yxati (bo'sh — xavfsiz). */
function unsupportedTags(html: string): string[] {
  if (!html.trim() || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const out = new Set<string>();
  doc.body.querySelectorAll("*").forEach((el) => {
    const t = el.tagName.toLowerCase();
    if (!SUPPORTED.has(t)) out.add(t);
  });
  return [...out];
}

type Props = {
  value: string;
  onChange: (html: string) => void;
  id?: string;
  lang?: string;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  /** Tahrir maydonining minimal balandligi (px). */
  minHeight?: number;
};

export function RichTextEditor({ value, onChange, id, lang, disabled, invalid, placeholder = "Matnni shu yerga yozing…", minHeight = 220 }: Props) {
  const unsupported = useMemo(() => unsupportedTags(value), [value]);
  // Qo'llanmaydigan teg bo'lsa — boshidanoq HTML kod rejimi (kontent yo'qolmasligi uchun).
  const [mode, setMode] = useState<"visual" | "code">(() => (unsupportedTags(value).length ? "code" : "visual"));
  const [picker, setPicker] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const lastEmitted = useRef(value);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } }),
      Image.configure({ inline: false, allowBase64: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder }),
      KeepClass,
    ],
    content: mode === "visual" ? value : "",
    editorProps: { attributes: { class: "rte__content", ...(lang ? { lang } : {}), ...(id ? { id } : {}), "aria-invalid": invalid ? "true" : "false" } },
    onUpdate: ({ editor: ed }) => {
      const html = ed.isEmpty ? "" : ed.getHTML();
      lastEmitted.current = html;
      onChange(html);
    },
  });

  // Tashqaridan kelgan qiymat (til tabi almashdi, versiya tiklandi) — qo'llanmaydigan teg bo'lsa kod rejimiga o'tadi.
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    if (unsupportedTags(value).length) {
      setMode("code");
      return;
    }
    if (editor && mode === "visual") editor.commands.setContent(value || "", false);
  }, [editor, value, mode]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  const toVisual = () => {
    if (unsupported.length && !window.confirm(`Bu matnda vizual muharrir qo'llamaydigan teglar bor: <${unsupported.join(">, <")}>.\nVizual rejimga o'tilsa, ular saqlashda olib tashlanishi mumkin. Davom etilsinmi?`)) return;
    lastEmitted.current = value;
    editor?.commands.setContent(value || "", false);
    setMode("visual");
  };

  const openLink = () => {
    if (!editor) return;
    setLinkUrl(editor.getAttributes("link").href ?? "");
    setLinkOpen(true);
  };
  const applyLink = () => {
    if (!editor) return;
    const url = linkUrl.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!url) chain.unsetLink().run();
    else chain.setLink({ href: url, target: /^https?:\/\//.test(url) ? "_blank" : null }).run();
    setLinkOpen(false);
  };

  return (
    <div className={`rte${invalid ? " rte--invalid" : ""}${disabled ? " rte--disabled" : ""}`}>
      <div className="rte__bar" role="toolbar" aria-label="Matn formatlash">
        {mode === "visual" && editor ? <Toolbar editor={editor} disabled={disabled} onLink={openLink} onImage={() => setPicker(true)} /> : <span className="rte__hint">HTML kod rejimi</span>}
        <span className="rte__spacer" />
        <button type="button" className="rte__mode" onClick={() => (mode === "visual" ? setMode("code") : toVisual())} aria-pressed={mode === "code"} title="Vizual va HTML kod rejimlari">
          {mode === "visual" ? "</> HTML kod" : "Vizual muharrir"}
        </button>
      </div>

      {linkOpen && mode === "visual" && (
        <div className="rte__linkbar">
          <input
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
              if (e.key === "Escape") setLinkOpen(false);
            }}
            placeholder="https://... yoki /pages/... (bo'sh — havolani olib tashlash)"
          />
          <button type="button" onClick={applyLink}>
            Qo&apos;llash
          </button>
          <button type="button" onClick={() => setLinkOpen(false)}>
            Bekor
          </button>
        </div>
      )}

      {mode === "code" && unsupported.length > 0 && (
        <p className="rte__note">
          Bu matnda vizual muharrir ko&apos;rsata olmaydigan teglar bor (&lt;{unsupported.join(">, <")}&gt;), shuning uchun HTML kod rejimida ochildi.
        </p>
      )}

      {mode === "visual" ? (
        <EditorContent editor={editor} style={{ minHeight }} className="rte__area" />
      ) : (
        <textarea
          id={id}
          lang={lang}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          spellCheck={false}
          className="rte__code"
          style={{ minHeight }}
          value={value}
          onChange={(e) => {
            lastEmitted.current = e.target.value;
            onChange(e.target.value);
          }}
        />
      )}

      <MediaPickerDialog
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(paths) => {
          const src = paths[0];
          if (src && editor) editor.chain().focus().setImage({ src, alt: "" }).run();
        }}
      />
    </div>
  );
}

function Btn({ on, active, disabled, title, children }: { on: () => void; active?: boolean; disabled?: boolean; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={`rte__btn${active ? " is-active" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={on}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, disabled, onLink, onImage }: { editor: Editor; disabled?: boolean; onLink: () => void; onImage: () => void }) {
  // Panel holati (faol tugmalar) har tranzaksiyada yangilanishi uchun.
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    editor.on("transaction", f);
    return () => {
      editor.off("transaction", f);
    };
  }, [editor]);
  const c = () => editor.chain().focus();
  const block = editor.isActive("heading", { level: 2 }) ? "h2" : editor.isActive("heading", { level: 3 }) ? "h3" : editor.isActive("heading", { level: 4 }) ? "h4" : "p";
  const inTable = editor.isActive("table");
  return (
    <>
      <select
        className="rte__select"
        value={block}
        disabled={disabled}
        aria-label="Matn turi"
        onChange={(e) => {
          const v = e.target.value;
          if (v === "p") c().setParagraph().run();
          else c().setHeading({ level: Number(v.slice(1)) as 2 | 3 | 4 }).run();
        }}
      >
        <option value="p">Oddiy matn</option>
        <option value="h2">Sarlavha 2</option>
        <option value="h3">Sarlavha 3</option>
        <option value="h4">Sarlavha 4</option>
      </select>
      <span className="rte__sep" />
      <Btn title="Qalin (Ctrl+B)" active={editor.isActive("bold")} disabled={disabled} on={() => c().toggleBold().run()}>
        <b>B</b>
      </Btn>
      <Btn title="Kursiv (Ctrl+I)" active={editor.isActive("italic")} disabled={disabled} on={() => c().toggleItalic().run()}>
        <i>I</i>
      </Btn>
      <Btn title="Tagiga chizilgan (Ctrl+U)" active={editor.isActive("underline")} disabled={disabled} on={() => c().toggleUnderline().run()}>
        <u>U</u>
      </Btn>
      <Btn title="O'chirilgan" active={editor.isActive("strike")} disabled={disabled} on={() => c().toggleStrike().run()}>
        <s>S</s>
      </Btn>
      <Btn title="Havola (Ctrl+K)" active={editor.isActive("link")} disabled={disabled} on={onLink}>
        🔗
      </Btn>
      <span className="rte__sep" />
      <Btn title="Belgili ro'yxat" active={editor.isActive("bulletList")} disabled={disabled} on={() => c().toggleBulletList().run()}>
        • ≡
      </Btn>
      <Btn title="Raqamli ro'yxat" active={editor.isActive("orderedList")} disabled={disabled} on={() => c().toggleOrderedList().run()}>
        1.≡
      </Btn>
      <Btn title="Iqtibos" active={editor.isActive("blockquote")} disabled={disabled} on={() => c().toggleBlockquote().run()}>
        ❝
      </Btn>
      <span className="rte__sep" />
      <Btn title="Chapga" active={editor.isActive({ textAlign: "left" })} disabled={disabled} on={() => c().setTextAlign("left").run()}>
        ⇤
      </Btn>
      <Btn title="Markazga" active={editor.isActive({ textAlign: "center" })} disabled={disabled} on={() => c().setTextAlign("center").run()}>
        ↔
      </Btn>
      <Btn title="O'ngga" active={editor.isActive({ textAlign: "right" })} disabled={disabled} on={() => c().setTextAlign("right").run()}>
        ⇥
      </Btn>
      <span className="rte__sep" />
      <Btn title="Rasm qo'shish (media kutubxonasidan)" disabled={disabled} on={onImage}>
        🖼
      </Btn>
      <Btn title="Jadval qo'shish (3×3)" disabled={disabled || inTable} on={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
        ▦
      </Btn>
      <Btn title="Gorizontal chiziq" disabled={disabled} on={() => c().setHorizontalRule().run()}>
        ―
      </Btn>
      {inTable && (
        <>
          <span className="rte__sep" />
          <Btn title="Qator qo'shish" disabled={disabled} on={() => c().addRowAfter().run()}>
            +qator
          </Btn>
          <Btn title="Ustun qo'shish" disabled={disabled} on={() => c().addColumnAfter().run()}>
            +ustun
          </Btn>
          <Btn title="Qatorni o'chirish" disabled={disabled} on={() => c().deleteRow().run()}>
            −qator
          </Btn>
          <Btn title="Ustunni o'chirish" disabled={disabled} on={() => c().deleteColumn().run()}>
            −ustun
          </Btn>
          <Btn title="Jadvalni o'chirish" disabled={disabled} on={() => c().deleteTable().run()}>
            ✕ jadval
          </Btn>
        </>
      )}
      <span className="rte__sep" />
      <Btn title="Formatni tozalash" disabled={disabled} on={() => c().unsetAllMarks().clearNodes().run()}>
        T̸
      </Btn>
      <Btn title="Bekor qilish (Ctrl+Z)" disabled={disabled || !editor.can().undo()} on={() => c().undo().run()}>
        ↶
      </Btn>
      <Btn title="Qaytarish (Ctrl+Y)" disabled={disabled || !editor.can().redo()} on={() => c().redo().run()}>
        ↷
      </Btn>
    </>
  );
}
