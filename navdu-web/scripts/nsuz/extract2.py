"""nsuz.uz sahifalarining blok tuzilmasini (CMS bloklari) va to'liq menyuni yig'adi.

Avval fetch.py, keyin extract.py, so'ng shu skript ishga tushiriladi.
Natija: src/content/pages.json (bloklar qo'shiladi) va src/content/menu.json.
"""
import re, glob, os, json, urllib.request, urllib.parse
from bs4 import BeautifulSoup

PROJ = r"C:\Users\User\Desktop\navdu-web"
IMGDIR = os.path.join(PROJ, "public", "nsu")
PAGES = os.path.join(PROJ, "src", "content", "pages.json")
MENU = os.path.join(PROJ, "src", "content", "menu.json")
dec = json.JSONDecoder()
pages = json.load(open(PAGES, encoding="utf-8"))
KNOWN = set(pages) | {"/pages/admission", "/pages/education", "/pages/international"}
FIX = {"/about": "/pages/about", "/events": "/news"}
SLUG = {}
for p in pages:
    SLUG.setdefault(p.rstrip("/").split("/")[-1], p)
for p in pages:  # /pages/<slug> ustun
    if p.count("/") == 2 and p.startswith("/pages/"):
        SLUG[p.split("/")[-1]] = p
img_fail = set()


def payload(raw):
    parts = re.findall(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)', raw)
    return "".join(json.loads(p) for p in parts)


def img(src):
    if not src:
        return None
    if src.startswith("http") and "nsuz.uz" not in src and "simplex.uz" not in src:
        return src
    path = urllib.parse.urlparse(src).path
    name = path.strip("/").replace("/", "-")
    dst = os.path.join(IMGDIR, name)
    if name in img_fail:
        return None
    if not (os.path.exists(dst) and os.path.getsize(dst) > 0):
        try:
            r = urllib.request.Request("https://nsuz.uz" + path, headers={"User-Agent": "Mozilla/5.0"})
            data = urllib.request.urlopen(r, timeout=40).read()
            open(dst, "wb").write(data)
        except Exception as e:
            img_fail.add(name)
            return None
    return "/nsu/" + name


def href(h):
    """Havola -> loyiha ichidagi manzil (yoki tashqi to'liq manzil)."""
    if not h:
        return None
    h = h.strip()
    if h.startswith("/uz/") or h == "/uz":
        h = h[3:] or "/"
    if h.startswith("/storage/"):
        return "https://nsuz.uz" + h
    if not h.startswith("/"):
        return h
    path = h.split("#")[0].split("?")[0]
    if path in KNOWN or path == "/":
        return h
    if path in FIX:
        return FIX[path]
    parts = path.strip("/").split("/")
    while parts:
        parts.pop()
        cand = "/" + "/".join(parts)
        if cand in KNOWN and cand != "/":
            return cand
    return "/"


ALLOWED = {"p", "strong", "b", "em", "i", "u", "a", "ul", "ol", "li", "br", "h2", "h3", "h4", "blockquote", "img",
           "table", "thead", "tbody", "tr", "td", "th", "span", "sup", "sub", "figure", "figcaption"}


def rich(html):
    """CMS matnini tozalaydi: faqat xavfsiz teglar, havola va rasmlar qayta yoziladi."""
    if not html:
        return ""
    if "<" not in html:
        return "<p>%s</p>" % html.replace("&", "&amp;").replace("<", "&lt;")
    s = BeautifulSoup(html, "lxml")
    body = s.body or s
    for t in body.find_all(True):
        if t.name in ("script", "style", "iframe", "object", "embed", "form", "input", "button"):
            t.decompose()
            continue
        if t.name == "h1":
            t.name = "h2"
        if t.name not in ALLOWED:
            t.unwrap()
            continue
        keep = {}
        if t.name == "a":
            h = href(t.get("href"))
            if h:
                keep["href"] = h
                if h.startswith("http"):
                    keep["target"] = "_blank"
                    keep["rel"] = "noopener"
        if t.name == "img":
            src = img(t.get("src"))
            if not src:
                t.decompose()
                continue
            keep = {"src": src, "alt": t.get("alt", ""), "loading": "lazy"}
        if t.name in ("td", "th"):
            for a in ("colspan", "rowspan"):
                if t.get(a):
                    keep[a] = t.get(a)
        t.attrs = keep
    return "".join(str(c) for c in body.children).strip()


def num(it):
    v = it.get("value")
    if isinstance(v, (int, float)) and float(v) == int(v):
        v = int(v)
        v = "%d" % v if v < 10000 else "{:,}".format(v).replace(",", " ")
    return "%s%s%s" % (it.get("prefix") or "", v, it.get("suffix") or "")


def link(label, url):
    h = href(url)
    return {"label": label, "href": h} if label and h else None


def page_ref(p):
    path = SLUG.get(p.get("slug"))
    if not path:
        return None
    return {"href": path, "title": p.get("title") or pages[path]["title"],
            "excerpt": p.get("excerpt") or pages[path]["lead"], "image": img(p.get("cover_image")),
            "date": pages[path]["date"]}


def norm(b):
    t = b["type"]
    c = b.get("content") or {}
    if t == "hero":
        return {"type": t, "title": c.get("title"), "subtitle": c.get("subtitle"), "image": img(c.get("background_image")),
                "cta": link(c.get("cta_label"), c.get("cta_url"))}
    if t == "text":
        h = rich(c.get("body"))
        return {"type": t, "html": h} if h else None
    if t == "stats":
        return {"type": t, "eyebrow": c.get("eyebrow"), "heading": c.get("heading"), "description": c.get("description"),
                "items": [{"value": num(i), "label": i.get("label")} for i in c.get("items") or []]}
    if t == "cards_grid":
        return {"type": "cards", "heading": c.get("heading"), "columns": c.get("columns") or 3,
                "cards": [{"image": img(k.get("image")), "title": k.get("title"), "description": k.get("description"),
                           "href": href(k.get("link"))} for k in c.get("cards") or []]}
    if t == "cta":
        return {"type": t, "heading": c.get("heading"), "body": c.get("body"),
                "primary": link(c.get("primary_label"), c.get("primary_url")),
                "secondary": link(c.get("secondary_label"), c.get("secondary_url"))}
    if t in ("features", "steps"):
        return {"type": t, "heading": c.get("heading"),
                "items": [{"icon": i.get("icon"), "title": i.get("title"), "description": i.get("description")}
                          for i in c.get(t) or []]}
    if t == "accordion":
        return {"type": t, "heading": c.get("heading"),
                "items": [{"q": i.get("question"), "html": rich(i.get("answer"))} for i in c.get("items") or []]}
    if t == "table":
        return {"type": t, "heading": c.get("heading"), "headers": c.get("headers") or [], "rows": c.get("rows") or []}
    if t == "gallery":
        ims = [{"src": img(i.get("image")), "caption": i.get("caption")} for i in c.get("images") or []]
        return {"type": t, "heading": c.get("heading"), "columns": c.get("columns") or 3,
                "images": [i for i in ims if i["src"]]}
    if t == "people":
        return {"type": t, "heading": c.get("heading"), "columns": c.get("columns") or 3,
                "people": [{"photo": img(p.get("photo")), "name": p.get("name"), "position": p.get("position"),
                            "email": p.get("email"), "phone": p.get("phone"), "href": href(p.get("link"))}
                           for p in c.get("people") or []]}
    if t == "tabs":
        return {"type": t, "heading": c.get("heading"),
                "tabs": [{"label": x.get("label"), "html": rich(x.get("body"))} for x in c.get("tabs") or []]}
    if t == "media":
        src = img(c.get("image"))
        return {"type": t, "src": src, "caption": c.get("caption"), "align": c.get("align")} if src else None
    if t == "quote":
        return {"type": t, "quote": c.get("quote"), "author": c.get("author"), "href": href(c.get("source_url"))}
    if t == "slider":
        return {"type": t, "slides": [{"image": img(s.get("image")), "href": href(s.get("url")), "title": s.get("title"),
                                       "subtitle": s.get("subtitle"), "cta": s.get("cta_label")}
                                      for s in c.get("slides") or []]}
    if t in ("related_pages", "latest_content"):
        refs = [r for r in (page_ref(p) for p in c.get("pages") or []) if r]
        return {"type": "pagelist", "heading": c.get("heading"), "pages": refs} if refs else None
    if t == "file_download":
        return {"type": "file", "title": c.get("title"), "href": href(c.get("file"))}
    if t == "contact_form":
        return {"type": "form", "fields": c.get("fields") or [], "submit": c.get("submit_label"),
                "success": c.get("success_message")}
    print("NOMA'LUM BLOK:", t)
    return None


# ── Bloklar ───────────────────────────────────────────────
import collections

stat = collections.Counter()
with_blocks = 0
for fn in sorted(glob.glob("html/*.html")):
    path = "/" + os.path.basename(fn)[:-5].replace("__", "/")
    path = path[3:] or "/"
    if path not in pages or not path.startswith("/pages"):
        continue
    pl = payload(open(fn, encoding="utf-8").read())
    seen = set()
    blocks = []
    for m in re.finditer(r'\{"block":\{"id":', pl):
        obj, _ = dec.raw_decode(pl, m.start())
        b = obj["block"]
        if b["id"] in seen:
            continue
        seen.add(b["id"])
        n = norm(b)
        if n:
            blocks.append(n)
            stat[n["type"]] += 1
    if blocks:
        pages[path]["blocks"] = blocks
        pages[path]["html"] = ""
        with_blocks += 1

# ── Menyu ─────────────────────────────────────────────────
pl = payload(open("html/uz.html", encoding="utf-8").read())
i = pl.find('"label":"Universitet","url":"/pages/about"')
raw_menu, _ = dec.raw_decode(pl, pl.rfind("[{", 0, i))


def menu_item(it):
    h = href(it.get("url"))
    return {"label": it["label"], "href": h, "external": bool(h and h.startswith("http")),
            "children": [menu_item(c) for c in sorted(it.get("children") or [], key=lambda x: x.get("position", 0))]}


menu = [menu_item(it) for it in sorted(raw_menu, key=lambda x: x.get("position", 0))]


def add_desc(it, top=False):
    h = (it.get("href") or "").split("#")[0]
    src = h if h in pages else ("/news" if top and not h else None)
    it["desc"] = pages[src]["lead"] if src else ""
    for c in it["children"]:
        add_desc(c)


for it in menu:
    add_desc(it, True)

json.dump(pages, open(PAGES, "w", encoding="utf-8"), ensure_ascii=False)
json.dump(menu, open(MENU, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def count(items):
    return sum(1 + count(i["children"]) for i in items)


print("blokli sahifalar:", with_blocks, "| bloklar:", sum(stat.values()), dict(stat))
print("menyu bandlari:", count(menu), "| yuklanmagan rasmlar:", sorted(img_fail))
print("bloksiz /pages:", [p for p in pages if p.startswith("/pages") and not pages[p].get("blocks")])
