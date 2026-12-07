import re,os,sys,time,urllib.request,concurrent.futures as cf
x=open("sitemap.xml",encoding="utf-8").read()
u=[a for a in re.findall(r"<loc>https://nsu\.simplex\.uz(/[^<]*)</loc>",x) if a.startswith("/uz")]
u+=["/uz/faculties","/uz/news","/uz/pages/admission","/uz/pages/education","/uz/pages/international","/uz/pages/privacy","/uz/pages/terms","/uz/pages/type/courses","/uz/pages/type/graduate","/uz/pages/type/phd","/uz/pages/type/undergraduate"]
u=list(dict.fromkeys(u))
os.makedirs("html",exist_ok=True)
def get(p):
    f="html/"+(p.strip("/").replace("/","__") or "root")+".html"
    if os.path.exists(f) and os.path.getsize(f)>2000: return p,"cached"
    try:
        r=urllib.request.Request("https://nsuz.uz"+p,headers={"User-Agent":"Mozilla/5.0"})
        with urllib.request.urlopen(r,timeout=40) as s: d=s.read(); code=s.status
        open(f,"wb").write(d); return p,f"{code} {len(d)}"
    except Exception as e: return p,"ERR "+str(e)[:80]
with cf.ThreadPoolExecutor(4) as ex:
    res=list(ex.map(get,u))
bad=[r for r in res if "ERR" in r[1]]
print(len(res),"bad",bad)
