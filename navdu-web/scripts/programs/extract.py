"""Namunaviy sayt (ndu.uz nusxasi: .src/ndu) dan ta'lim dasturlarini UZ/RU/EN JSON ga ajratadi.

    python3 -I scripts/programs/extract.py .src/ndu src/content/programs

Manba HTML ishonchsiz deb olinadi: faqat oq ro'yxatdagi teglar, atributsiz qoladi.
O'zbekcha matn yangi lotin yozuvida (ş, ç, ö, ğ) kelgani uchun saytdagi yozuvga o'giriladi.
"""
import html, json, os, re, sys
from html.parser import HTMLParser

SRC, OUT = sys.argv[1], sys.argv[2]
DIRS = {"uz": "", "ru": "ru", "en": "en"}
LEVELS = {"bachelor": ("education-bachelor.html", "bakalavriat-"), "master": ("education-master.html", "magistratura-")}
KEEP = {"p", "ul", "ol", "li", "h4", "h5", "table", "tr", "th", "td", "strong", "span"}
CLASSES = {"prog-list", "prog-terms", "prog-table--num"}

def old_latin(s):
    """Yangi lotin -> amaldagi lotin: ş->sh, ç->ch, ö->o‘, ğ->g‘."""
    def tutuq(m):
        word = re.search(r"\S*$", m.string[: m.start()]).group(0) + re.match(r"\S*", m.string[m.start():]).group(0)
        # o‘ va g‘ harflari hamda fan kodlari (raqamli so'z) o'zgarmaydi.
        return "‘" if m.string[m.start() - 1] in "oOgG" or any(c.isdigit() for c in word) else "’"
    s = re.sub(r"(?<=[^\W\d_])‘(?=[^\W\d_])", tutuq, s)
    def sub(m):
        c, rest = m.group(0), s[m.end(): m.end() + 1]
        prev = s[m.start() - 1: m.start()]
        low = {"ş": "sh", "ç": "ch", "ö": "o‘", "ğ": "g‘"}[c.lower()]
        if c.islower():
            return low
        caps = rest.isupper() or (not rest.isalpha() and prev.isupper())
        return low.upper() if caps else low[0].upper() + low[1:]
    return re.sub("[şçöğŞÇÖĞ]", sub, s)

class Clean(HTMLParser):
    def __init__(self, conv):
        super().__init__(convert_charrefs=True)
        self.out, self.conv = [], conv
    def handle_starttag(self, tag, attrs):
        if tag not in KEEP:
            return
        a = dict(attrs)
        extra = ""
        cls = " ".join(c for c in (a.get("class") or "").split() if c in CLASSES)
        if cls:
            extra += f' class="{cls}"'
        for k in ("colspan", "rowspan"):
            if (a.get(k) or "").isdigit():
                extra += f' {k}="{a[k]}"'
        if tag == "table":
            self.out.append('<div class="prog-scroll">')
        self.out.append(f"<{tag}{extra}>")
    def handle_endtag(self, tag):
        if tag in KEEP:
            self.out.append(f"</{tag}>")
            if tag == "table":
                self.out.append("</div>")
    def handle_data(self, data):
        self.out.append(html.escape(self.conv(data), quote=False))

def cut_div(s, cls):
    """class=cls bo'lgan div ni ichidagi hamma narsa bilan olib tashlaydi."""
    while (i := s.find(f'<div class="{cls}"')) >= 0:
        depth = 0
        for m in re.finditer(r"<div\b|</div>", s[i:]):
            depth += 1 if m.group(0) != "</div>" else -1
            if not depth:
                s = s[:i] + s[i + m.end():]
                break
        else:
            raise ValueError("yopilmagan div " + cls)
    return s

def plain(s, conv):
    return conv(html.unescape(re.sub(r"<[^>]+>", "", s))).strip()

def program(path, conv):
    t = open(path, encoding="utf-8").read()
    title = plain(re.search(r'<section id="sp-page-title".*?<h1>(.*?)</h1>', t, re.S).group(1), conv)
    facts = [[plain(k, conv), plain(v, conv)] for k, v in re.findall(r'<div class="prog-fact"><dt>(.*?)</dt><dd>(.*?)</dd></div>', t, re.S)]
    sections = []
    for sid, body in re.findall(r'<section id="(prog-\d|prog-apply)"[^>]*>(.*?)</section>', t, re.S):
        h = re.search(r'<h3 class="sppb-addon-title">(.*?)</h3>', body, re.S)
        if not h:
            continue
        inner = body[body.index('<div class="sppb-addon-content">'):]
        p = Clean(conv)
        p.feed(cut_div(inner, "prog-apply"))
        p.close()
        text = "".join(p.out).strip()
        if plain(text, str):
            sections.append({"id": sid, "title": plain(h.group(1), conv), "html": text})
    assert title and facts and len(sections) >= 6, (path, len(facts), len(sections))
    return {"title": title, "facts": facts, "sections": sections}

data = {}
for lang, d in DIRS.items():
    conv = old_latin if lang == "uz" else (lambda s: s)
    data[lang] = {}
    for level, (index, prefix) in LEVELS.items():
        idx = open(os.path.join(SRC, d, index), encoding="utf-8").read()
        items = []
        for li in re.findall(r'<li class="prog-item".*?</li>', idx, re.S):
            href = re.search(r'href="([a-z0-9-]+)\.html"', li).group(1)
            assert href.startswith(prefix), href
            get = lambda c: plain(re.search(rf'<span class="prog-item-{c}">(.*?)</span>', li, re.S).group(1), conv)
            items.append({"slug": href[len(prefix):], "code": get("code"), "name": get("title"), "meta": get("meta"),
                          **program(os.path.join(SRC, d, href + ".html"), conv)})
        data[lang][level] = items

for level in LEVELS:
    slugs = {l: sorted(p["slug"] for p in data[l][level]) for l in DIRS}
    assert slugs["uz"] == slugs["ru"] == slugs["en"], level
    print(level, len(slugs["uz"]), "dastur x 3 til")
os.makedirs(OUT, exist_ok=True)
for lang, v in data.items():
    json.dump(v, open(os.path.join(OUT, lang + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
