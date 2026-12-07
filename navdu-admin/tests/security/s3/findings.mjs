// Live PoCs for S3 findings (QA only). Cleans up after itself.
import { api } from "./lib.mjs";
const G = "2c0cd9f1-b9c6-4667-a5ae-be55bc55f4f9";
const PUB = { Origin: "http://localhost:3000" };

// S3-01: manager (no pages.publish) changes live slug/title of a published page
let p = (await api("qa.admin", "POST", "/api/v1/admin/pages", { slug: "/qa-s3-page", title: { uz: "QA-S3 page" }, tenantId: G, blocks: [] })).json.data;
p = (await api("qa.admin", "POST", `/api/v1/admin/pages/${p.id}/publish`, { version: p.version })).json.data;
console.log("public before", (await api(null, "GET", "/api/v1/public/pages?slug=/qa-s3-page", undefined, PUB)).status);
const r1 = await api("qa.gullar", "PATCH", `/api/v1/admin/pages/${p.id}`, { version: p.version, slug: "/qa-s3-moved", title: { uz: "QA-S3 DRAFT TITLE (unpublished)" } });
console.log("manager PATCH slug", r1.status, r1.json?.data?.status);
console.log("public old slug", (await api(null, "GET", "/api/v1/public/pages?slug=/qa-s3-page", undefined, PUB)).status);
console.log("public new slug", (await api(null, "GET", "/api/v1/public/pages?slug=/qa-s3-moved", undefined, PUB)).status);
const list = (await api(null, "GET", "/api/v1/public/pages", undefined, PUB)).json.data.find((x) => x.slug === "/qa-s3-moved");
console.log("public list title", JSON.stringify(list?.title));
const cur = (await api("qa.admin", "GET", `/api/v1/admin/pages/${p.id}`)).json.data;
console.log("cleanup delete", (await api("qa.admin", "DELETE", `/api/v1/admin/pages/${p.id}?version=${cur.version}`)).status);

// S3-02: unrelated-tenant manager writes vr.pricing; public /vr picks an arbitrary row
const before = (await api(null, "GET", "/api/v1/public/vr", undefined, PUB)).json.data.pricing;
console.log("public vr pricing", JSON.stringify(before));
const ex = await api("qa.gullar", "GET", `/api/v1/admin/settings/vr.pricing?tenantId=${G}`);
const r2 = await api("qa.gullar", "PUT", "/api/v1/admin/settings/vr.pricing", { tenantId: G, value: before, version: ex.status === 200 ? ex.json.data.version : null });
console.log("gullar PUT vr.pricing tenant=gullar", r2.status, r2.json?.error?.code ?? "");
const rows = (await api("qa.admin", "GET", "/api/v1/admin/settings")).json.data.filter((s) => s.key === "vr.pricing").map((s) => `${s.tenantId ?? "global"}`);
console.log("vr.pricing rows", rows.join(","));

// S3-03: manager rewrites own tenant telegramChatId (order-notification destination)
const t = (await api("qa.gullar", "GET", `/api/v1/admin/tenants/${G}`)).json.data;
const r3 = await api("qa.gullar", "PATCH", `/api/v1/admin/tenants/${G}`, { version: t.version, telegramChatId: "@qa_s3_test" });
console.log("gullar PATCH telegramChatId", r3.status, r3.json?.data?.telegramChatId);
if (r3.status === 200) console.log("revert", (await api("qa.gullar", "PATCH", `/api/v1/admin/tenants/${G}`, { version: r3.json.data.version, telegramChatId: t.telegramChatId })).status);

// S3-04: operator (no tenant) sees all tenants' orders/phones
const o = (await api("qa.operator", "GET", "/api/v1/admin/orders?q=QA-S3")).json.data;
console.log("operator sees tenants", [...new Set(o.map((x) => x.tenantId.slice(0, 8)))].join(","), "phones", o.map((x) => x.customerPhone).join(","));

// Public exposure scan
const SENS = /passwordHash|telegramChatId|"ip"|userAgent|customerPhone|lastLoginIp|"stock"|assigneeId|"note"/;
for (const ep of ["menus", "catalog", "vr", "pages", "pages?slug=/", "navigation", "gallery", "settings", "lists/faq", "lists/sets", "lists/tours", "lists/landmarks", "lists/programs", "lists/greenhouse-crops", "lists/greenhouse-tours", "lists/partners"]) {
  const r = await api(null, "GET", `/api/v1/public/${ep}`, undefined, PUB);
  const m = r.text.match(SENS);
  console.log("public", ep, r.status, m ? `LEAK ${m[0]}` : "clean", r.text.includes("tenantId") ? "(has tenantId)" : "");
}
