"""QA: har bir birlik tarjima qilinganini va teg, havola, raqamlar saqlanganini tekshiradi."""
import collections, glob, json, os, re, sys

bad = 0
for f in sorted(glob.glob("i18n/units/*.json")):
    src = json.load(open(f)); name = os.path.basename(f)
    for lang in ("ru", "en"):
        p = f"i18n/{lang}/{name}"
        tr = json.load(open(p)) if os.path.exists(p) else {}
        errs = []
        for k, s in src.items():
            t = tr.get(k, "")
            if not t.strip(): errs.append((k, "tarjima yo'q")); continue
            for label, rx in (("teg", r"</?[a-zA-Z][^>]*?(?=[\s/>])"), ("havola", r'href="[^"]*"'), ("email", r"[\w.+-]+@[\w-]+\.\w+"), ("o'rinbosar", r"\{\w+\}")):
                if collections.Counter(re.findall(rx, s)) != collections.Counter(re.findall(rx, t)): errs.append((k, label + " farqi"))
            digits = lambda x: collections.Counter(re.findall(r"\d{3,}", re.sub(r"(?<=\d)[  ,.](?=\d{3})", "", x)))
            if digits(s) - digits(t): errs.append((k, "raqam yo'qolgan: " + ",".join(digits(s) - digits(t))))
            if re.search(r"[oOgG]‘", re.sub(r"<[^>]+>", " ", t)): errs.append((k, "o'zbekcha so'z qolgan bo'lishi mumkin"))
            if lang == "en" and re.search(r"[Ѐ-ӿ]", t): errs.append((k, "kirill harfi"))
        errs += [(k, "ortiqcha kalit") for k in tr.keys() - src.keys()]
        bad += len(errs)
        print(f"{lang}/{name}: {len(src)} birlik, {len(errs)} muammo")
        for k, e in errs[:25]: print("   ", k, e, "|", src.get(k, "")[:70])
sys.exit(1 if bad else 0)
