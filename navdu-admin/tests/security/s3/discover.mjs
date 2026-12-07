import { api } from "./lib.mjs";
const g = async (p) => (await api("qa.admin", "GET", p)).json;
const t = await g("/api/v1/admin/tenants?size=100");
for (const x of t.data) console.log("tenant", x.id, x.slug, x.kind, x.telegramChatId);
const first = async (res, q = "") => { const r = await g(`/api/v1/admin/${res}?size=100${q}`); return r?.data ?? r; };
for (const res of ["venues", "menu-categories", "dishes", "shop-categories", "products", "product-variants", "attractions", "greenhouse-crops", "sets", "leads", "media"]) {
  const d = await first(res);
  const byT = {};
  for (const r of d) (byT[r.tenantId ?? "null"] ??= []).push(r.id);
  console.log(res, Object.entries(byT).map(([k, v]) => `${k.slice(0, 8)}:${v.length}:${v[0]}`).join(" | "));
}
const o = await g("/api/v1/admin/orders?size=100");
const byT = {};
for (const r of o.data) (byT[r.tenantId ?? "null"] ??= []).push(`${r.id}/${r.status}/v${r.version}`);
console.log("orders", JSON.stringify(byT).slice(0, 1500));
const p = await g("/api/v1/admin/pages?size=100");
console.log("pages", p.data.map((x) => `${x.slug}:${(x.tenantId ?? "null").slice(0, 8)}:${x.id}`).join(" "));
