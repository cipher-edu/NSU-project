"""Tarjima birliklari: src/content dan matnlarni ajratadi.
  python3 scripts/i18n/units.py <nom> <sahifa yo'li | menu> ...
Natija: i18n/units/<nom>.json  {id: o'zbekcha matn}.  Tarjima: i18n/<til>/<nom>.json {id: tarjima}.
Boshqa bo'laklarda bor matn qayta chiqarilmaydi."""
import glob, hashlib, json, re, sys

SKIP = {"href", "icon", "image", "src", "type", "align", "email", "phone", "url", "img", "external", "required"}

def uid(s): return hashlib.sha1(s.encode()).hexdigest()[:12]

def strings(o, key=None):
    if isinstance(o, dict):
        if o.get("type") == "form": return
        for k, v in o.items():
            if k in SKIP or (k == "html" and "blocks" in o and o["blocks"]): continue
            yield from strings(v, k)
    elif isinstance(o, list):
        for v in o: yield from strings(v, key)
    elif isinstance(o, str):
        text = re.sub(r"<[^>]+>", " ", o).strip()
        if re.search(r"[^\W\d_]", text) and not re.fullmatch(r"(https?://|/|mailto:|tel:)\S*|\S+@\S+\.\w+", text):
            yield o

if __name__ == "__main__":
    name, targets = sys.argv[1], sys.argv[2:]
    pages = json.load(open("src/content/pages.json"))
    done = {k for f in glob.glob("i18n/units/*.json") if f != f"i18n/units/{name}.json" for k in json.load(open(f))}
    out = {}
    for t in targets:
        data = json.load(open("src/content/menu.json")) if t == "menu" else pages[t]
        for s in strings(data):
            if uid(s) not in done: out[uid(s)] = s
    json.dump(out, open(f"i18n/units/{name}.json", "w"), ensure_ascii=False, indent=1)
    print(name, len(out), "birlik", sum(len(re.sub(r"<[^>]+>", " ", s).split()) for s in out.values()), "so'z")
