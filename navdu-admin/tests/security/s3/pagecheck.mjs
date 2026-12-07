import { page, api } from "./lib.mjs";
const zo = "b7978fe9-f79e-4a71-a5c6-e2602bc27f80";
const probes = { "/users": "qa.owner", "/audit": "auth.login", "/security": "ip", "/settings": "Sayt ma", "/orders": "QA-S3 Zarafshan", "/venues": "971915c8", "/shop": "dfc454b9", "/pages": "/taomlar/zarafshan", ["/orders/" + zo]: "QA-S3 Zarafshan", "/tenants": "burger", "/kit": "UI kit", "/media": "0084cad8" };
for (const u of ["qa.zarafshan", "qa.gullar", "qa.operator", "qa.editor"]) {
  const row = [];
  for (const [p, needle] of Object.entries(probes)) {
    const r = await page(u, p);
    const err = /NEXT_HTTP_ERROR_FALLBACK;404|Ruxsat yo.q|ruxsatingiz yo.q|FORBIDDEN|Kirish taqiqlangan/i.test(r.text);
    row.push(`${p.slice(0, 12)}=${r.status}${r.text.includes(needle) ? "+DATA" : ""}${err ? "/err" : ""}`);
  }
  console.log(u, row.join(" "));
}
const l = (await api("qa.admin", "GET", "/api/v1/admin/leads?q=QA-S3")).json.data.find((x) => x.name.endsWith("Z"));
const r = await api("qa.gullar", "PATCH", `/api/v1/admin/leads/${l.id}`, { version: l.version, status: "contacted" });
console.log("G patch Z lead valid body", r.status, r.json?.error?.code, r.json?.error?.fields);
