import { adminRoute } from "@/server/http/admin";
import { collectionHandlers } from "@/server/http/crud-routes";
import { PayloadTooLargeError, UnsupportedMediaTypeError, ValidationError } from "@/server/http/errors";
import { created } from "@/server/http/response";
import { readBytesLimited, readJson } from "@/server/http/validation";
import { defaultDeps } from "@/server/services/deps";
import { mediaService } from "@/server/services/resources";
import { MAX_UPLOAD_BYTES, uploadMedia } from "@/server/upload";
import { mediaCrud } from "../_special";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const list = collectionHandlers(mediaCrud);
export const GET = list.GET;

/**
 * multipart/form-data: file (jpeg/png/webp/avif ≤10MB, sniffed by magic bytes) + optional tenantId, folder, alt.uz/ru/en, credit, license, tags.
 * application/json: register an existing site path ({ path: "/images/...", ... }).
 */
export const POST = adminRoute(async ({ actor, req }) => {
  // Check permission BEFORE reading up to 10 MB into memory.
  defaultDeps.authorize(actor, "media.create");
  const ct = req.headers.get("content-type") ?? "";
  if (/^multipart\/form-data/i.test(ct)) {
    const len = Number(req.headers.get("content-length") ?? "0");
    // S2-09: oversize → 413 (header check first, then streaming limit)
    if (len > MAX_UPLOAD_BYTES + 64 * 1024) throw new PayloadTooLargeError("Fayl hajmi 10 MB dan oshmasligi kerak");
    const bytes = await readBytesLimited(req, MAX_UPLOAD_BYTES + 64 * 1024).catch((e) => {
      throw e instanceof PayloadTooLargeError ? new PayloadTooLargeError("Fayl hajmi 10 MB dan oshmasligi kerak") : e;
    });
    let form: FormData;
    try {
      form = await new Response(bytes as BodyInit, { headers: { "content-type": ct } }).formData();
    } catch {
      throw new ValidationError("Forma ma'lumotlari noto'g'ri");
    }
    return created(await uploadMedia(actor, form));
  }
  if (/^application\/json/i.test(ct)) return created(await mediaService.create(actor, await readJson(req)));
  throw new UnsupportedMediaTypeError("multipart/form-data yoki application/json kutilgan");
});
