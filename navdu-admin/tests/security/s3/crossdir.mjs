// S3-06 PoC: flower-shop manager creates a restaurant venue (menu.*) and a VR attraction in its own tenant. Inactive + deleted afterwards.
import { api } from "./lib.mjs";
const v = await api("qa.gullar", "POST", "/api/v1/admin/venues", { slug: "qa-s3-venue", name: "QA-S3 venue", kind: { uz: "x" }, about: { uz: "x" }, isActive: false });
console.log("gullar create venue", v.status, v.json?.data?.tenantId);
if (v.status === 201) console.log("cleanup", (await api("qa.gullar", "DELETE", `/api/v1/admin/venues/${v.json.data.id}`)).status);
const a = await api("qa.gullar", "POST", "/api/v1/admin/attractions", { code: 99901, category: "vr", name: { uz: "QA-S3" }, type: { uz: "x" }, isActive: false });
console.log("gullar create attraction", a.status, a.json?.error?.code ?? a.json?.data?.tenantId, a.json?.error?.fields ? JSON.stringify(a.json.error.fields) : "");
if (a.status === 201) console.log("cleanup", (await api("qa.gullar", "DELETE", `/api/v1/admin/attractions/${a.json.data.id}`)).status);
