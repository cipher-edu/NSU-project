// S3 live authorization matrix against QA (http://localhost:3200). Run: node tests/security/s3/authz.mjs
// Expectation per check: `want` = allowed HTTP statuses. Anything else = FAIL (potential finding).
import { api, page } from "./lib.mjs";

const T = { Z: "acea3a72-b2d9-43e6-9bfc-0ae909113f51", G: "2c0cd9f1-b9c6-4667-a5ae-be55bc55f4f9", BURGER: "7bf0d97b-c98c-42e3-ae3f-6743733f6c00" };
const results = [];
async function check(name, user, method, path, body, want) {
  const r = await api(user, method, path, body);
  const ok = want.includes(r.status);
  results.push({ ok, name, user, method, path, status: r.status, code: r.json?.error?.code });
  return r;
}
const A = (p, q = "") => api("qa.admin", "GET", `/api/v1/admin/${p}${q}`).then((r) => r.json.data);

// ---------- discover ids (admin read only) ----------
const zDish = (await A("dishes", `?filter[tenantId]=${T.Z}&size=2`));
const bDish = (await A("dishes", `?filter[tenantId]=${T.BURGER}&size=1`))[0];
const zCat = (await A("menu-categories", `?filter[tenantId]=${T.Z}&size=1`))[0];
const bCat = (await A("menu-categories", `?filter[tenantId]=${T.BURGER}&size=1`))[0];
const zVenue = (await A("venues", `?filter[tenantId]=${T.Z}`))[0];
const gProd = (await A("products", `?size=1`))[0];
const gVar = (await A("product-variants", `?size=1`))[0];
const gCat = (await A("shop-categories", `?size=1`))[0];
const orders = await A("orders", `?q=QA-S3&size=10`);
const zOrder = orders.find((o) => o.tenantId === T.Z), gOrder = orders.find((o) => o.tenantId === T.G);
const leads = await A("leads", `?q=QA-S3&size=10`);
const zLead = leads.find((o) => o.tenantId === T.Z), gLead = leads.find((o) => o.tenantId === T.G);
const pages = await A("pages", `?size=100`);
const zPage = pages.find((p) => p.slug === "/taomlar/zarafshan"), gPage = pages.find((p) => p.slug === "/gullar"), globalPage = pages.find((p) => p.slug === "/");
const NF = [404], DENY = [403, 404], BAD = [400, 403, 404];

// ---------- IDOR: qa.gullar against zarafshan ----------
const u = "qa.gullar";
await check("G read Z dish", u, "GET", `/api/v1/admin/dishes/${zDish[0].id}`, undefined, NF);
await check("G patch Z dish", u, "PATCH", `/api/v1/admin/dishes/${zDish[0].id}`, { version: zDish[0].version, price: 1 }, NF);
await check("G delete Z dish", u, "DELETE", `/api/v1/admin/dishes/${zDish[0].id}`, undefined, NF);
await check("G restore Z dish", u, "POST", `/api/v1/admin/dishes/${zDish[0].id}/restore`, undefined, NF);
await check("G read Z category", u, "GET", `/api/v1/admin/menu-categories/${zCat.id}`, undefined, NF);
await check("G patch Z category", u, "PATCH", `/api/v1/admin/menu-categories/${zCat.id}`, { version: zCat.version, isActive: false }, NF);
await check("G read Z venue", u, "GET", `/api/v1/admin/venues/${zVenue.id}`, undefined, NF);
await check("G create dish under Z category", u, "POST", `/api/v1/admin/dishes`, { categoryId: zCat.id, slug: "qa-s3-x", name: { uz: "QA-S3" }, price: 1 }, BAD);
await check("G create shop-category tenantId=Z", u, "POST", `/api/v1/admin/shop-categories`, { tenantId: T.Z, slug: "qa-s3-x", name: { uz: "QA-S3" } }, BAD);
await check("G create venue tenantId=Z", u, "POST", `/api/v1/admin/venues`, { tenantId: T.Z, slug: "qa-s3-x", name: "QA-S3", kind: { uz: "x" }, about: { uz: "x" } }, BAD);
await check("G list dishes filter tenant Z (expect empty)", u, "GET", `/api/v1/admin/dishes?filter[tenantId]=${T.Z}`, undefined, [200]);
const gl = await api(u, "GET", `/api/v1/admin/dishes?filter[tenantId]=${T.Z}`);
results.push({ ok: gl.json?.meta?.total === 0, name: "G dish list Z total==0", user: u, status: gl.json?.meta?.total });
await check("G reorder Z dishes", u, "POST", `/api/v1/admin/dishes/reorder`, { ids: zDish.map((d) => d.id) }, NF);
await check("G reorder mixed own+Z variants", u, "POST", `/api/v1/admin/product-variants/reorder`, { ids: [gVar.id, zDish[0].id] }, NF);
await check("G read Z order", u, "GET", `/api/v1/admin/orders/${zOrder.id}`, undefined, NF);
await check("G patch Z order", u, "PATCH", `/api/v1/admin/orders/${zOrder.id}`, { version: zOrder.version, note: "QA-S3 pwned" }, NF);
await check("G transition Z order", u, "POST", `/api/v1/admin/orders/${zOrder.id}/transition`, { to: "cancelled" }, NF);
await check("G delete Z order (no perm)", u, "DELETE", `/api/v1/admin/orders/${zOrder.id}`, undefined, DENY);
await check("G read Z lead", u, "GET", `/api/v1/admin/leads/${zLead.id}`, undefined, NF);
await check("G patch Z lead", u, "PATCH", `/api/v1/admin/leads/${zLead.id}`, { version: zLead.version, status: "lost" }, NF);
await check("G move own lead to Z", u, "PATCH", `/api/v1/admin/leads/${gLead.id}`, { version: gLead.version, tenantId: T.Z }, DENY);
await check("G read Z page", u, "GET", `/api/v1/admin/pages/${zPage.id}`, undefined, NF);
await check("G patch Z page", u, "PATCH", `/api/v1/admin/pages/${zPage.id}`, { version: zPage.version, title: { uz: "QA-S3" } }, NF);
await check("G Z page versions", u, "GET", `/api/v1/admin/pages/${zPage.id}/versions`, undefined, NF);
await check("G Z page version 1", u, "GET", `/api/v1/admin/pages/${zPage.id}/versions/1`, undefined, NF);
await check("G read global page", u, "GET", `/api/v1/admin/pages/${globalPage.id}`, undefined, NF);
await check("G publish own page (no pages.publish)", u, "POST", `/api/v1/admin/pages/${gPage.id}/publish`, { version: gPage.version }, DENY);
await check("G read Z tenant", u, "GET", `/api/v1/admin/tenants/${T.Z}`, undefined, NF);
await check("G patch Z tenant telegram", u, "PATCH", `/api/v1/admin/tenants/${T.Z}`, { version: 1, telegramChatId: "@qa_s3_attacker" }, NF);
await check("G create tenant", u, "POST", `/api/v1/admin/tenants`, { slug: "qa-s3", kind: "park", name: { uz: "QA-S3" } }, DENY);
await check("G settings site.contact PUT", u, "PUT", `/api/v1/admin/settings/site.contact`, { value: { phones: [], telegram: "x", instagram: "x" }, version: 1 }, DENY);
await check("G settings site.info GET (global)", u, "GET", `/api/v1/admin/settings/site.info`, undefined, DENY);
await check("G settings vr.pricing PUT global", u, "PUT", `/api/v1/admin/settings/vr.pricing`, { value: { sessionPrice: 1, kidsEntryPrice: 1, tableGameCodes: [] }, version: 1 }, DENY);
await check("G settings vr.pricing PUT tenant=Z", u, "PUT", `/api/v1/admin/settings/vr.pricing`, { tenantId: T.Z, value: { sessionPrice: 1, kidsEntryPrice: 1, tableGameCodes: [] } }, DENY);
await check("G audit-log", u, "GET", `/api/v1/admin/audit-log`, undefined, DENY);
await check("G security-incidents", u, "GET", `/api/v1/admin/security-incidents`, undefined, DENY);
await check("G ip-blocks", u, "GET", `/api/v1/admin/ip-blocks`, undefined, DENY);
await check("G users", u, "GET", `/api/v1/admin/users`, undefined, DENY);
await check("G users/self", u, "GET", `/api/v1/admin/users/41708c65-6d11-4012-9887-f143b7541544`, undefined, DENY);
await check("G users/self PATCH role", u, "PATCH", `/api/v1/admin/users/41708c65-6d11-4012-9887-f143b7541544`, { role: "owner" }, [403, 404, 405]);
await check("G media restore/patch global media", u, "PATCH", `/api/v1/admin/media/0084cad8-c441-47b0-8654-add3f55f96e1`, { version: 1, tenantId: T.G }, NF);
await check("G upload-register media tenant=Z", u, "POST", `/api/v1/admin/media`, { path: "/images/qa-s3.jpg", tenantId: T.Z }, BAD);

// ---------- qa.zarafshan: move child to another tenant's parent ----------
const z = "qa.zarafshan";
await check("Z move own dish to burger category", z, "PATCH", `/api/v1/admin/dishes/${zDish[1].id}`, { version: zDish[1].version, categoryId: bCat.id }, BAD);
await check("Z move own category to burger venue", z, "PATCH", `/api/v1/admin/menu-categories/${zCat.id}`, { version: zCat.version, venueId: (await A("venues", `?filter[tenantId]=${T.BURGER}`))[0].id }, BAD);
await check("Z reorder mixed own+burger dish", z, "POST", `/api/v1/admin/dishes/reorder`, { ids: [zDish[0].id, bDish.id] }, NF);
await check("Z read G product", z, "GET", `/api/v1/admin/products/${gProd.id}`, undefined, NF);
await check("Z patch G variant price", z, "PATCH", `/api/v1/admin/product-variants/${gVar.id}`, { version: gVar.version, price: 1 }, NF);
await check("Z create variant under G product", z, "POST", `/api/v1/admin/product-variants`, { productId: gProd.id, sku: "QA-S3-X", label: { uz: "x" }, price: 1 }, BAD);
await check("Z create product under G category", z, "POST", `/api/v1/admin/products`, { categoryId: gCat.id, slug: "qa-s3-x", name: { uz: "QA-S3" } }, BAD);
await check("Z read G order", z, "GET", `/api/v1/admin/orders/${gOrder.id}`, undefined, NF);
await check("Z transition G order", z, "POST", `/api/v1/admin/orders/${gOrder.id}/transition`, { to: "confirmed" }, NF);
await check("Z create order with G items", z, "POST", `/api/v1/admin/orders`, { customerName: "QA-S3", customerPhone: "+998900000399", items: [{ kind: "variant", id: gVar.id, qty: 1 }] }, DENY);
await check("Z create order tenantId=G", z, "POST", `/api/v1/admin/orders`, { customerName: "QA-S3", customerPhone: "+998900000399", tenantId: T.G, items: [{ kind: "variant", id: gVar.id, qty: 1 }] }, DENY);
const zo = await api(z, "GET", `/api/v1/admin/orders?size=100`);
results.push({ ok: zo.json.data.every((o) => o.tenantId === T.Z), name: "Z order list only own tenant", user: z, status: zo.json.data.length });
const zs = await api(z, "GET", `/api/v1/admin/stats`);
results.push({ ok: (zs.json.data.recentOrders ?? []).every((o) => o.tenantId === T.Z), name: "Z stats only own tenant", user: z, status: zs.status });
const zset = await api(z, "GET", `/api/v1/admin/settings`);
results.push({ ok: zset.status === 200 && zset.json.data.every((s) => s.tenantId === T.Z), name: "Z settings list only own tenant", user: z, status: zset.status });

// ---------- operator ----------
const o = "qa.operator";
await check("O list orders", o, "GET", `/api/v1/admin/orders`, undefined, [200]);
await check("O dishes", o, "GET", `/api/v1/admin/dishes`, undefined, DENY);
await check("O pages", o, "GET", `/api/v1/admin/pages`, undefined, DENY);
await check("O settings", o, "GET", `/api/v1/admin/settings`, undefined, DENY);
await check("O users", o, "GET", `/api/v1/admin/users`, undefined, DENY);
await check("O audit", o, "GET", `/api/v1/admin/audit-log`, undefined, DENY);
await check("O create order", o, "POST", `/api/v1/admin/orders`, { customerName: "QA-S3", customerPhone: "+998900000399", items: [{ kind: "dish", id: zDish[0].id, qty: 1 }] }, DENY);
await check("O delete order", o, "DELETE", `/api/v1/admin/orders/${zOrder.id}`, undefined, DENY);
await check("O patch tenant telegram", o, "PATCH", `/api/v1/admin/tenants/${T.Z}`, { version: 1, telegramChatId: "@qa_s3" }, DENY);
await check("O create lead", o, "POST", `/api/v1/admin/leads`, { name: "QA-S3", phone: "+998900000399" }, DENY);
await check("O media", o, "GET", `/api/v1/admin/media`, undefined, DENY);

// ---------- editor ----------
const e = "qa.editor";
await check("E dishes", e, "GET", `/api/v1/admin/dishes`, undefined, DENY);
await check("E orders", e, "GET", `/api/v1/admin/orders`, undefined, DENY);
await check("E leads", e, "GET", `/api/v1/admin/leads`, undefined, DENY);
await check("E settings", e, "GET", `/api/v1/admin/settings`, undefined, DENY);
await check("E settings PUT site.contact", e, "PUT", `/api/v1/admin/settings/site.contact`, { value: { phones: [], telegram: "x", instagram: "x" }, version: 1 }, DENY);
await check("E tenants", e, "GET", `/api/v1/admin/tenants`, undefined, DENY);
await check("E users", e, "GET", `/api/v1/admin/users`, undefined, DENY);
await check("E audit", e, "GET", `/api/v1/admin/audit-log`, undefined, DENY);
await check("E ip-blocks POST", e, "POST", `/api/v1/admin/ip-blocks`, { ip: "203.0.113.9", minutes: 1, reason: "QA-S3" }, DENY);
await check("E read tenant page (Z)", e, "GET", `/api/v1/admin/pages/${zPage.id}`, undefined, [200]);
await check("E stats", e, "GET", `/api/v1/admin/stats`, undefined, [200]);

// ---------- admin (non-owner) ----------
await check("Admin users", "qa.admin", "GET", `/api/v1/admin/users`, undefined, DENY);
await check("Admin audit", "qa.admin", "GET", `/api/v1/admin/audit-log`, undefined, DENY);
await check("Admin security", "qa.admin", "GET", `/api/v1/admin/security-incidents`, undefined, DENY);

// ---------- UI page access (hidden menu vs reachable URL) ----------
const PAGES = ["/", "/pages", "/navigation", "/gallery", "/media", "/faq", "/venues", "/shop", "/vr", "/greenhouse", "/sets", "/tours", "/programs", "/partners", "/orders", "/leads", "/users", "/tenants", "/settings", "/audit", "/security", "/kit"];
const pageMatrix = {};
for (const user of ["qa.zarafshan", "qa.gullar", "qa.operator", "qa.editor"]) {
  pageMatrix[user] = {};
  const home = await page(user, "/");
  const navHrefs = new Set([...home.text.matchAll(/href="(\/[a-z]*)"/g)].map((m) => m[1]));
  for (const p of PAGES) {
    const r = await page(user, p);
    const forbidden = r.status >= 400 || /Ruxsat yo.q|FORBIDDEN|403/.test(r.text.slice(0, 200000)) && !/<table/.test(r.text);
    pageMatrix[user][p] = `${r.status}${forbidden ? "F" : ""}${navHrefs.has(p) ? "/nav" : ""}`;
  }
  // foreign detail pages
  pageMatrix[user]["/orders/<Z>"] = (await page(user, `/orders/${zOrder.id}`)).status;
  pageMatrix[user]["/pages/<Z>"] = (await page(user, `/pages/${zPage.id}`)).status;
  pageMatrix[user]["/venues/<Z>"] = (await page(user, `/venues/${zVenue.id}`)).status;
  pageMatrix[user]["/shop/<G>"] = (await page(user, `/shop/${gProd.id}`)).status;
}

const fails = results.filter((r) => !r.ok);
console.log(`checks: ${results.length}, fails: ${fails.length}`);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} [${r.user}] ${r.name} -> ${r.status}${r.code ? " " + r.code : ""}`);
console.log(JSON.stringify(pageMatrix, null, 1));
