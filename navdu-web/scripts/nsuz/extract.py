import re, os, json, glob, html as H, urllib.request, urllib.parse
from bs4 import BeautifulSoup, NavigableString, Tag

PROJ = r"C:\Users\User\Desktop\navdu-web"
IMGDIR = os.path.join(PROJ, "public", "nsu")
os.makedirs(IMGDIR, exist_ok=True)
imgs = {}


def img_local(src):
    if src.startswith("/_next/image"):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(H.unescape(src)).query)
        src = q.get("url", [""])[0]
    if not src or src.startswith("data:"):
        return None
    if src.startswith("http") and "nsuz.uz" not in src and "simplex.uz" not in src:
        return src
    path = urllib.parse.urlparse(src).path
    name = path.strip("/").replace("/", "-")
    if name not in imgs:
        dst = os.path.join(IMGDIR, name)
        if not os.path.exists(dst):
            try:
                r = urllib.request.Request("https://nsuz.uz" + path, headers={"User-Agent": "Mozilla/5.0"})
                open(dst, "wb").write(urllib.request.urlopen(r, timeout=40).read())
            except Exception as e:
                print("IMG FAIL", path, e)
                imgs[name] = None
                return None
        imgs[name] = "/nsu/" + name
    return imgs[name]


def link(href):
    if not href:
        return None
    if href.startswith("/uz"):
        return href[3:] or "/"
    if href.startswith(("/en", "/ru")):
        return None
    if href.startswith("/storage/"):
        return "https://nsuz.uz" + href
    return href


INLINE = {"a", "strong", "b", "em", "i", "br", "span", "time", "small", "sup", "sub", "u", "mark", "code", "abbr", "label"}
BLOCK = {"h1", "h2", "h3", "h4", "h5", "h6", "p", "ul", "ol", "li", "blockquote", "table", "figure", "hr", "div",
         "section", "article", "header", "aside", "nav", "dl", "dt", "dd", "footer", "main", "thead", "tbody", "tr",
         "td", "th", "figcaption", "pre", "details", "summary"}
SKIP = {"script", "style", "svg", "noscript", "button", "form", "input", "select", "textarea", "iframe", "video",
        "audio", "canvas", "template"}


def esc(t):
    return H.escape(t, quote=False)


def cls(e):
    return e.get("class") or []


def hidden(e):
    return e.get("aria-hidden") == "true" or "sr-only" in cls(e) or e.get("hidden") is not None


def has_block(e):
    for d in e.descendants:
        if isinstance(d, Tag) and d.name in BLOCK and not hidden(d):
            return True
    return False


def plain(t):
    return re.sub(r"<[^>]+>", "", t).strip()


def inline_one(c):
    """one inline element -> html"""
    if c.name in SKIP or hidden(c):
        return ""
    if c.name == "br":
        return "<br>"
    if c.name == "img":
        s = img_local(c.get("src", ""))
        return '<img src="%s" alt="%s" loading="lazy">' % (s, H.escape(c.get("alt", ""))) if s else ""
    if c.name == "a":
        t = inline(c).strip()
        h = link(c.get("href"))
        if t and h:
            ext = ' target="_blank" rel="noopener"' if h.startswith("http") else ""
            return '<a href="%s"%s>%s</a>' % (H.escape(h), ext, t)
        return t
    if c.name in ("strong", "b"):
        t = inline(c).strip()
        return "<strong>%s</strong>" % t if t else ""
    if c.name in ("em", "i"):
        t = inline(c).strip()
        return "<em>%s</em>" % t if t else ""
    if c.name in ("sup", "sub"):
        return "<%s>%s</%s>" % (c.name, inline(c), c.name)
    return inline(c)


def inline(e):
    out = []
    for c in e.children:
        if isinstance(c, NavigableString):
            if c.__class__.__name__ in ("Comment", "Doctype"):
                continue
            out.append(esc(re.sub(r"\s+", " ", str(c))))
        elif isinstance(c, Tag):
            out.append(inline_one(c))
    return re.sub(r"\s+", " ", "".join(out))


def blocks(e):
    """children of a container -> html"""
    out = []
    run = []

    def flush():
        t = re.sub(r"\s+", " ", "".join(run)).strip()
        run.clear()
        if plain(t) or "<img" in t:
            out.append("<p>%s</p>" % t)

    for c in e.children:
        if isinstance(c, NavigableString):
            if c.__class__.__name__ in ("Comment", "Doctype"):
                continue
            run.append(esc(str(c)))
            continue
        if c.name in SKIP or hidden(c):
            continue
        if c.name == "img":
            flush()
            out.append(block(c))
            continue
        if c.name in INLINE and not has_block(c) and not c.find("img"):
            run.append(" " + inline_one(c) + " ")
            continue
        flush()
        out.append(block(c))
    flush()
    return "".join(o for o in out if o)


def block(e):
    n = e.name
    c = cls(e)
    if n == "img":
        s = img_local(e.get("src", ""))
        return '<figure><img src="%s" alt="%s" loading="lazy"></figure>' % (s, H.escape(e.get("alt", ""))) if s else ""
    if n in ("h1", "h2", "h3", "h4", "h5", "h6"):
        t = inline(e).strip()
        lvl = {"h1": "h2", "h2": "h2", "h3": "h3", "h4": "h4", "h5": "h4", "h6": "h4"}[n]
        return "<%s>%s</%s>" % (lvl, t, lvl) if t else ""
    if n == "p":
        t = inline(e).strip()
        return "<p>%s</p>" % t if t else ""
    if n in ("ul", "ol"):
        if "grid" in c:
            return grid(e)
        items = []
        for li in e.find_all("li", recursive=False):
            t = blocks(li) if has_block(li) else inline(li).strip()
            if t:
                items.append("<li>%s</li>" % t)
        return "<%s>%s</%s>" % (n, "".join(items), n) if items else ""
    if n == "blockquote":
        t = blocks(e) if has_block(e) else "<p>%s</p>" % inline(e).strip()
        return "<blockquote>%s</blockquote>" % t
    if n == "table":
        rows = []
        for tr in e.find_all("tr"):
            cells = "".join("<%s>%s</%s>" % (td.name, inline(td).strip(), td.name)
                            for td in tr.find_all(["td", "th"], recursive=False))
            if cells:
                rows.append("<tr>%s</tr>" % cells)
        return '<div class="table"><table>%s</table></div>' % "".join(rows) if rows else ""
    if n == "hr":
        return ""
    if n == "a":
        h = link(e.get("href"))
        inner = blocks(e)
        if not inner:
            return ""
        if not h:
            return '<div class="cell">%s</div>' % inner
        ext = ' target="_blank" rel="noopener"' if h.startswith("http") else ""
        return '<a class="cell cell--link" href="%s"%s>%s</a>' % (H.escape(h), ext, inner)
    # containers
    if any(k.startswith("aspect-") for k in c) and not e.find("img"):
        t = e.get_text(" ", strip=True)
        if 0 < len(t) <= 3:
            return '<div class="avatar">%s</div>' % esc(t)
    if "grid" in c and not any(x.endswith("grid-cols-12") for x in c):
        kids = [k for k in e.find_all(recursive=False) if k.name not in SKIP and not hidden(k)]
        if len(kids) >= 2:
            return grid(e)
    if not has_block(e) and not e.find("img"):
        t = inline(e).strip()
        if not plain(t):
            return ""
        if "tabular-nums" in c:
            return '<p class="num">%s</p>' % t
        return "<p>%s</p>" % t
    return blocks(e)


def grid(e):
    cells = []
    for k in e.find_all(recursive=False):
        if k.name in SKIP or hidden(k):
            continue
        if k.name == "a":
            b = block(k)
        else:
            inner = block(k)
            b = '<div class="cell">%s</div>' % inner if inner else ""
            if inner.startswith('<a class="cell') and inner.endswith("</a>") and inner.count('<a class="cell') == 1:
                b = inner
        if b:
            cells.append(b)
    if not cells:
        return ""
    return '<div class="grid">%s</div>' % "".join(cells)


def fmt(v):
    return ("%d" % v if v < 10000 else "{:,}".format(v).replace(",", " "))


STAT = re.compile(
    r'\{\\"value\\":([0-9.]+)(?:,\\"prefix\\":(null|\\"[^"\\]*\\"))?(?:,\\"suffix\\":(null|\\"[^"\\]*\\"))?,\\"label\\":\\"(.*?)\\"\}')


def fix_stats(soup, raw):
    d = {}
    for m in STAT.finditer(raw):
        v, p, s, l = m.groups()
        f = float(v)
        v = fmt(int(f)) if f == int(f) else v
        cl = lambda x: "" if x in (None, "null") else x.replace('\\"', "")
        d[re.sub(r"\W", "", l)] = cl(p) + v + cl(s)
    n = 0
    for el in soup.find_all(class_="tabular-nums"):
        sib = el.find_next_sibling()
        if sib is None:
            continue
        key = re.sub(r"\W", "", sib.get_text(" ", strip=True))
        if key in d:
            el.clear()
            el.append(d[key])
            n += 1
    return n


pages = {}
zeros = []
for fn in sorted(glob.glob("html/*.html")):
    path = "/" + os.path.basename(fn)[:-5].replace("__", "/")
    path = path[3:] or "/"
    raw = open(fn, encoding="utf-8").read()
    soup = BeautifulSoup(raw, "lxml")
    fix_stats(soup, raw)
    main = soup.find("main")
    for t in main(list(SKIP)):
        t.decompose()
    title = (soup.title.string or "").replace(" — NavDU", "").strip() if soup.title else ""
    desc = soup.find("meta", attrs={"name": "description"})
    desc = desc.get("content", "") if desc else ""
    h1 = main.find("h1")
    lead = date = tag = ""
    nav = None
    tm = None
    if h1:
        title = h1.get_text(" ", strip=True) or title
        p = h1.find_next_sibling("p")
        if p:
            lead = p.get_text(" ", strip=True)
            p.decompose()
        tm = h1.parent.find("time")
        if tm:
            date = tm.get_text(" ", strip=True)
        sp = h1.find_previous_sibling("span")
        if sp:
            tag = sp.get_text(" ", strip=True)
            sp.decompose()
    art = main.find("article", recursive=False)
    if path.startswith("/pages") and art and art.find("header", recursive=False):
        art.find("header", recursive=False).decompose()
        aside = art.find("aside")
        if aside:
            nt = aside.find("h3")
            items = []
            nv = aside.find("nav")
            for a in (nv.find_all("a") if nv else []):
                h = link(a.get("href"))
                if h:
                    items.append({"href": h, "label": a.get_text(" ", strip=True)})
            nav = {"title": nt.get_text(strip=True) if nt else "", "items": items}
            (aside.parent if any("col-span-3" in x for x in cls(aside.parent)) else aside).decompose()
        body = art
    else:
        first = main.find(recursive=False)
        if first is not None and first.name == "div" and len(first.get_text(" ", strip=True)) < 20 and first.find("a"):
            first.decompose()
        if h1:
            if tm:
                (tm.parent if tm.parent is not h1.parent else tm).decompose()
            h1.decompose()
        body = main
    html = blocks(body)
    html = html.replace("</a><a ", "</a> <a ")
    html = re.sub(r"<p>((?:<a [^>]*>[^<]*</a>\s*)+)</p>", r'<p class="links">\1</p>', html)
    if tag in ("Faculty", "News", "Faculties"):
        tag = ""
    if re.search(r'class="num">0\D{0,2}</p>', html):
        zeros.append(path)
    pages[path] = {"title": title, "lead": lead, "date": date, "tag": tag, "desc": desc, "nav": nav, "html": html}

KNOWN = set(pages) | {"/pages/admission", "/pages/education", "/pages/international"}
FIX = {"/about": "/pages/about", "/events": "/news"}
fixed = {}


def repair(h):
    if not h.startswith("/") or h.startswith("/nsu/") or h in KNOWN:
        return h
    new = FIX.get(h)
    if not new:
        parts = h.strip("/").split("/")
        new = "/"
        while parts:
            parts.pop()
            cand = "/" + "/".join(parts)
            if cand in KNOWN and cand != "/":
                new = cand
                break
    fixed[h] = new
    return new


for v in pages.values():
    v["html"] = re.sub(r'href="(/[^"#?]*)"', lambda m: 'href="%s"' % repair(m.group(1)), v["html"])
    if v["nav"]:
        for n in v["nav"]["items"]:
            n["href"] = repair(n["href"])
print("tuzatilgan havolalar:", fixed)

os.makedirs(os.path.join(PROJ, "src", "content"), exist_ok=True)
json.dump(pages, open(os.path.join(PROJ, "src", "content", "pages.json"), "w", encoding="utf-8"), ensure_ascii=False)
json.dump(pages, open("pages.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
rep = open("report.txt", "w", encoding="utf-8")
for k, v in pages.items():
    rep.write("%s | %s | lead %d | %s | nav %s | html %d | grids %d imgs %d\n" % (
        k, v["title"], len(v["lead"]), v["date"], len(v["nav"]["items"]) if v["nav"] else "-", len(v["html"]),
        v["html"].count('class="grid"'), v["html"].count("<img")))
print(len(pages), "pages; images:", len(imgs), "zeros:", zeros)
