/**
 * Allowlist HTML sanitizer for admin-edited rich text (page html, text/accordion/tabs block html, news html, program sections).
 * Pure function, no dependencies (works in Node and Edge).
 *
 * Kept: structural/text tags (p, h1–h6, lists, tables, blockquote, figure, a, img, …), attributes `class`, `title`, `lang`, `dir`,
 *   `a[href,target,rel]`, `img[src,alt,width,height,loading]`, `td/th[colspan,rowspan,scope]`, `ol[start,type]`.
 * Removed: <script>/<style>/<iframe>/<object>/… WITH their content, comments, unknown tags (content kept), every `on*` handler,
 *   `style`, and URLs with schemes other than http(s)/mailto/tel (javascript:, data:, vbscript: …, also entity-obfuscated).
 * `target="_blank"` links get `rel="noopener noreferrer"`.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "del", "ins", "sub", "sup", "small", "mark",
  "span", "div", "section", "article", "aside", "header", "footer", "nav", "blockquote", "q", "cite", "abbr", "figure", "figcaption",
  "ul", "ol", "li", "dl", "dt", "dd", "a", "img", "picture", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "colgroup", "col",
  "code", "pre", "kbd", "time", "address", "details", "summary",
]);
const VOID_TAGS = new Set(["br", "hr", "img", "col"]);
/** Dropped together with everything inside. */
const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "noscript", "noembed", "noframes", "template", "svg", "math",
  "textarea", "select", "option", "title", "head", "xmp", "plaintext", "base", "link", "meta", "form", "button", "input", "audio", "video", "source", "canvas",
]);
const GLOBAL_ATTRS = new Set(["class", "title", "lang", "dir"]);
const ALIGN_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th"]);
const TEXT_ALIGN_RE = /^\s*text-align\s*:\s*(left|center|right|justify)\s*;?\s*$/i;
const TAG_ATTRS: Record<string, Set<string>> = {
  p: new Set(["style"]),
  h1: new Set(["style"]),
  h2: new Set(["style"]),
  h3: new Set(["style"]),
  h4: new Set(["style"]),
  h5: new Set(["style"]),
  h6: new Set(["style"]),
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "loading"]),
  td: new Set(["colspan", "rowspan", "scope", "style"]),
  th: new Set(["colspan", "rowspan", "scope", "style"]),
  ol: new Set(["start", "type", "reversed"]),
  col: new Set(["span"]),
  colgroup: new Set(["span"]),
  time: new Set(["datetime"]),
  details: new Set(["open"]),
};

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", colon: ":", tab: "\t", newline: "\n", sol: "/", lpar: "(", rpar: ")" };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Safe URL for href/src: relative, #anchor, ?query, http(s), (href only) mailto:, tel:. Returns the decoded URL or null. */
export function safeUrl(raw: string, kind: "href" | "src"): string | null {
  const decoded = decodeEntities(raw).trim();
  if (!decoded || decoded.length > 2000) return null;
  // browsers ignore control chars / whitespace inside the scheme ("java\tscript:")
  const probe = decoded.replace(/[\u0000- \u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").toLowerCase();
  // Reject protocol-relative URLs (//evil.com, /\evil.com, \/evil.com)
  if (/^[/\\]{2}/.test(probe)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(probe);
  if (scheme) {
    const ok = kind === "href" ? ["http", "https", "mailto", "tel"] : ["https"];
    if (!ok.includes(scheme[1])) return null;
  }
  return decoded;
}

const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function cleanAttrs(tag: string, raw: string): string {
  const out: [string, string][] = [];
  const seen = new Set<string>();
  const allowed = TAG_ATTRS[tag];
  for (const m of raw.matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase();
    if (seen.has(name)) continue;
    if (name.startsWith("on") || !(GLOBAL_ATTRS.has(name) || allowed?.has(name))) continue;
    let value = m[2] ?? m[3] ?? m[4] ?? "";
    if (name === "href" || name === "src") {
      const u = safeUrl(value, name === "href" ? "href" : "src");
      if (u === null) continue;
      value = u;
    } else if (name === "style") {
      if (!ALIGN_TAGS.has(tag)) continue;
      const align = TEXT_ALIGN_RE.exec(decodeEntities(value));
      if (!align) continue;
      value = `text-align: ${align[1].toLowerCase()}`;
    } else {
      value = decodeEntities(value);
      if (name === "target" && !/^_(blank|self|parent|top)$/.test(value)) continue;
      if (["colspan", "rowspan", "start", "span", "width", "height"].includes(name) && !/^\d{1,5}%?$/.test(value)) continue;
      if (name === "loading" && !/^(lazy|eager)$/.test(value)) continue;
      if (name === "dir" && !/^(ltr|rtl|auto)$/.test(value)) continue;
    }
    seen.add(name);
    out.push([name, value.slice(0, 2000)]);
  }
  if (tag === "a" && out.some(([n, v]) => n === "target" && v === "_blank")) {
    const i = out.findIndex(([n]) => n === "rel");
    const rel = new Set((i >= 0 ? out[i][1] : "").split(/\s+/).filter(Boolean));
    rel.add("noopener");
    rel.add("noreferrer");
    if (i >= 0) out[i] = ["rel", [...rel].join(" ")];
    else out.push(["rel", [...rel].join(" ")]);
  }
  return out.map(([n, v]) => (v === "" && (n === "reversed" || n === "open") ? ` ${n}` : ` ${n}="${escAttr(v)}"`)).join("");
}

/** Sanitizes an HTML fragment. Idempotent; never throws. */
export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  const s = String(input).replace(/\u0000/g, "");
  let out = "";
  let i = 0;
  const n = s.length;
  while (i < n) {
    const lt = s.indexOf("<", i);
    if (lt === -1) {
      out += s.slice(i);
      break;
    }
    out += s.slice(i, lt);
    // comments / doctype / CDATA / processing instructions → dropped
    if (s.startsWith("<!--", lt)) {
      const end = s.indexOf("-->", lt + 4);
      i = end === -1 ? n : end + 3;
      continue;
    }
    if (s[lt + 1] === "!" || s[lt + 1] === "?") {
      const end = s.indexOf(">", lt);
      i = end === -1 ? n : end + 1;
      continue;
    }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(s.slice(lt, lt + 8192));
    if (!m) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    i = lt + m[0].length;
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing && !VOID_TAGS.has(tag) && !/\/\s*$/.test(m[3])) {
        const re = new RegExp(`</${tag}\\s*>`, "i");
        const rest = s.slice(i);
        const hit = re.exec(rest);
        i = hit ? i + hit.index + hit[0].length : n;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue; // unknown tag: drop the tag, keep its text
    if (closing) {
      if (!VOID_TAGS.has(tag)) out += `</${tag}>`;
      continue;
    }
    out += `<${tag}${cleanAttrs(tag, m[3])}>`;
  }
  return out;
}
