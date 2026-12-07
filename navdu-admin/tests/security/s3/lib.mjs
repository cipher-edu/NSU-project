// S3 authz live-test helpers. Targets ONLY the QA instance (http://localhost:3200).
// Passwords are read from the QA accounts file (QA_ACCOUNTS env or default scratchpad path) — never printed.
import fs from "node:fs";

export const BASE = "http://localhost:3200";
if (!BASE.startsWith("http://localhost:3200")) throw new Error("QA only");
const ACCOUNTS = process.env.QA_ACCOUNTS ?? "/private/tmp/claude-501/s/379584054988/scratchpad/qa/test-accounts.json";

const COOKIES = process.env.S3_COOKIES ?? "/private/tmp/claude-501/s/379584054988/scratchpad/s3-cookies.json";
const cache = fs.existsSync(COOKIES) ? JSON.parse(fs.readFileSync(COOKIES, "utf8")) : {};
export async function login(name) {
  if (cache[name]) return cache[name];
  const acc = JSON.parse(fs.readFileSync(ACCOUNTS, "utf8"))[name];
  const html = await (await fetch(`${BASE}/login`)).text();
  const form = new FormData();
  for (const m of html.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/>/g)) {
    form.append(m[1], (m[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  }
  form.append("login", name);
  form.append("password", acc.password);
  const res = await fetch(`${BASE}/login`, { method: "POST", body: form, redirect: "manual", headers: { Origin: BASE } });
  const sc = res.headers.getSetCookie?.() ?? [];
  const c = sc.map((x) => x.split(";")[0]).find((x) => x.startsWith("mk_admin="));
  if (!c) throw new Error(`login failed for ${name}: ${res.status} ${(await res.text()).match(/(Juda ko'p[^<"]*|Login yoki parol[^<"]*)/)?.[0] ?? ""}`);
  cache[name] = c;
  fs.writeFileSync(COOKIES, JSON.stringify(cache), { mode: 0o600 });
  return c;
}

export async function api(user, method, path, body, extraHeaders = {}) {
  const cookie = user ? await login(user) : "";
  const headers = { Origin: BASE, ...(cookie ? { Cookie: cookie } : {}), ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text, headers: res.headers };
}

export async function page(user, path) {
  const cookie = await login(user);
  const res = await fetch(`${BASE}${path}`, { headers: { Cookie: cookie }, redirect: "manual" });
  return { status: res.status, location: res.headers.get("location"), text: await res.text() };
}
