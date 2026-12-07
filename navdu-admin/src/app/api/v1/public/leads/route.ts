import { created } from "@/server/http/response";
import { preflight, publicPost } from "@/server/http/public";
import { isDuplicate } from "@/server/security";
import { publicCreateLead, zPublicLead } from "@/server/services/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const OPTIONS = preflight("POST, OPTIONS");

/**
 * Site application/contact form (navdu-web POST /api/apply proxies here with X-Forwarded-For).
 * Body: { kind, name, phone, email?, level?, subject?, message, lang, sourcePath?, website? (honeypot) } → 201 { data: { number } }.
 * Pipeline (http/public.ts): Origin allowlist → IP block → rate limit → size → IDS → zod. Telegram failure never loses the lead.
 */
export const POST = publicPost({
  bucket: "leads",
  schema: zPublicLead,
  maxBytes: 16 * 1024,
  manualGlobalCount: true,
  detect: { stringFields: ["kind", "name", "phone", "email", "level", "subject", "message", "lang", "sourcePath", "website"], multilineFields: ["message"] },
  handler: async ({ body, ip, userAgent, req, spendBudget }) => {
    // honeypot: pretend success, store nothing, do NOT spend global budget
    if (body.website) return created({ number: null });
    // Idempotency-Key (scoped to phone digits) or same phone+kind+message within 10 min → no duplicate row
    const phoneDigits = body.phone.replace(/\D/g, "");
    const idem = req.headers.get("idempotency-key")?.trim().slice(0, 100);
    const key = idem ? `lead:idem:${phoneDigits}:${idem}` : ["lead", phoneDigits, body.kind, body.message.trim().slice(0, 200)].join(":");
    if (isDuplicate(key)) return created({ number: null, duplicate: true });
    spendBudget();
    return created(await publicCreateLead(body, { ip, userAgent }));
  },
});
