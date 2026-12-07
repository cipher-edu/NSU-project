"""Saytda ko'rinadigan har bir matn ikkala tilda tarjimaga ega ekanini tekshiradi."""
import glob, json, sys
sys.path.insert(0, "scripts/i18n")
from units import strings, uid
pages = json.load(open("src/content/pages.json"))
data = [v for k, v in pages.items() if k not in ("/pages/blocks-demo", "/pages/home-hero")] + [json.load(open("src/content/menu.json"))]
need = {uid(s): s for d in data for s in strings(d)}
bad = 0
for lang in ("ru", "en"):
    have = {k for f in glob.glob(f"i18n/{lang}/*.json") for k in json.load(open(f))}
    miss = [s for k, s in need.items() if k not in have]
    bad += len(miss)
    print(lang, "kerak", len(need), "tarjimasiz", len(miss), [m[:50] for m in miss[:5]])
sys.exit(bad > 0)
