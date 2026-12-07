// Creates QA-S3 test orders/leads (one per tenant) as qa.admin. Idempotent-ish: skips if QA-S3 orders exist.
import { api } from "./lib.mjs";
const Z = "acea3a72-b2d9-43e6-9bfc-0ae909113f51", G = "2c0cd9f1-b9c6-4667-a5ae-be55bc55f4f9";
const ex = await api("qa.admin", "GET", "/api/v1/admin/orders?q=QA-S3&size=50");
if (ex.json.data.length >= 2) { console.log("exists", ex.json.data.map((o) => `${o.tenantId.slice(0,8)} ${o.id}`)); process.exit(0); }
const dish = (await api("qa.admin", "GET", `/api/v1/admin/dishes?filter[tenantId]=${Z}&filter[isAvailable]=true&size=1`)).json.data[0];
const variant = (await api("qa.admin", "GET", `/api/v1/admin/product-variants?filter[isActive]=true&size=1`)).json.data[0];
for (const [name, item, phone] of [["QA-S3 Zarafshan", { kind: "dish", id: dish.id, qty: 1 }, "+998900000301"], ["QA-S3 Gullar", { kind: "variant", id: variant.id, qty: 1 }, "+998900000302"]]) {
  const r = await api("qa.admin", "POST", "/api/v1/admin/orders", { customerName: name, customerPhone: phone, items: [item], note: "QA-S3 internal note" });
  console.log(name, r.status, r.json?.data?.id ?? JSON.stringify(r.json));
}
for (const [name, tenantId] of [["QA-S3 lead Z", Z], ["QA-S3 lead G", G]]) {
  const r = await api("qa.admin", "POST", "/api/v1/admin/leads", { name, phone: "+998900000303", tenantId, message: "QA-S3" });
  console.log(name, r.status, r.json?.data?.id ?? JSON.stringify(r.json));
}
