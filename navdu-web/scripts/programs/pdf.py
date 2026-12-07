"""Dastur JSON laridan PDF fayllar: public/files/programs/<til>/<daraja>-<slug>.pdf

    bash scripts/programs/pdf.sh
"""
import html, json, os
from multiprocessing import Pool
from weasyprint import HTML

UNI = {"uz": "Navoiy davlat universiteti", "ru": "Навоийский государственный университет", "en": "Navoi State University"}
LEVEL = {"uz": {"bachelor": "Bakalavriat", "master": "Magistratura"}, "ru": {"bachelor": "Бакалавриат", "master": "Магистратура"},
         "en": {"bachelor": "Bachelor’s programme", "master": "Master’s programme"}}
CSS = """
@page { size: A4; margin: 18mm 16mm; @bottom-center { content: counter(page) " / " counter(pages); font-size: 8pt; color: #676b65 } }
body { font-family: 'DejaVu Sans'; font-size: 9.5pt; line-height: 1.45; color: #2b2f2c }
h1 { font-size: 18pt; color: #0e3330; margin: 4pt 0 10pt } h2 { font-size: 13pt; color: #0e3330; margin: 16pt 0 6pt; border-bottom: 1pt solid #a98a3d; padding-bottom: 3pt }
h4, h5 { margin: 10pt 0 4pt; color: #0e3330 } h2, h4, h5 { break-after: avoid }
.uni { color: #676b65; font-size: 9pt }
table { width: 100%; border-collapse: collapse; margin: 6pt 0; font-size: 8.5pt }
th, td { border: .5pt solid #c6c1b1; padding: 4pt 5pt; text-align: left; vertical-align: top; overflow-wrap: anywhere }
th { background: #e7f0ed } tr { break-inside: avoid }
.prog-table--num td:first-child { white-space: nowrap }
li { margin-bottom: 2pt } .prog-terms span { display: block }
"""

def make(job):
    lang, level, p = job
    facts = "".join(f"<tr><th>{html.escape(k)}</th><td>{html.escape(v)}</td></tr>" for k, v in p["facts"])
    body = "".join(f"<h2>{html.escape(s['title'])}</h2>{s['html']}" for s in p["sections"])
    doc = (f'<!doctype html><html lang="{lang}"><meta charset="utf-8"><title>{html.escape(p["name"])} — {p["code"]}</title><style>{CSS}</style>'
           f'<p class="uni">{UNI[lang]} · {LEVEL[lang][level]}</p><h1>{html.escape(p["name"])}</h1><table>{facts}</table>{body}')
    def no_fetch(url):
        raise ValueError("tashqi manba taqiqlangan: " + url)
    HTML(string=doc, url_fetcher=no_fetch).write_pdf(f"public/files/programs/{lang}/{level}-{p['slug']}.pdf")

if __name__ == "__main__":
    jobs = []
    for lang in UNI:
        os.makedirs(f"public/files/programs/{lang}", exist_ok=True)
        data = json.load(open(f"src/content/programs/{lang}.json", encoding="utf-8"))
        jobs += [(lang, level, p) for level, items in data.items() for p in items]
    with Pool(6) as pool:
        pool.map(make, jobs)
    print(len(jobs), "PDF tayyor")
