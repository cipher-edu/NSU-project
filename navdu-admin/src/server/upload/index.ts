/**
 * Media upload service (used by POST /api/v1/admin/media and D2 Server Actions).
 *   const media = await uploadMedia(actor, formData);  // field "file" + optional folder, alt.uz/ru/en, credit, license, tags
 */
import "server-only";
import { z } from "zod";
import { PayloadTooLargeError, ValidationError } from "../http/errors";
import { parseInput } from "../http/validation";
import { defaultDeps } from "../services/deps";
import { mediaService } from "../services/resources";
import { zText } from "../services/schemas";
import type { Actor } from "../services/types";
import { MAX_UPLOAD_BYTES } from "./sniff";
import { deleteStored, storeImage } from "./storage";

export { MAX_UPLOAD_BYTES, ALLOWED_MIME, sniffImage } from "./sniff";
export { openFile, PUBLIC_PREFIX } from "./storage";

const zMeta = z.object({
  folder: zText(100).optional(),
  credit: zText(300).optional(),
  license: zText(200).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  alt: z.object({ uz: zText(500).default(""), ru: zText(500).default(""), en: zText(500).default("") }).optional(),
});

const str = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export async function uploadMedia(actor: Actor, form: FormData) {
  defaultDeps.authorize(actor, "media.create");
  const file = form.get("file");
  if (!file || typeof file === "string") throw new ValidationError("Fayl tanlanmagan", { file: "Majburiy" });
  if (file.size > MAX_UPLOAD_BYTES) throw new PayloadTooLargeError("Fayl hajmi 10 MB dan oshmasligi kerak");
  const tagsRaw = str(form.get("tags"));
  const meta = parseInput(zMeta, {
    folder: str(form.get("folder")),
    credit: str(form.get("credit")),
    license: str(form.get("license")),
    tags: tagsRaw ? tagsRaw.split(",").map((t) => t.trim()).filter(Boolean) : undefined,
    alt: str(form.get("alt.uz")) || str(form.get("alt.ru")) || str(form.get("alt.en")) ? { uz: str(form.get("alt.uz")) ?? "", ru: str(form.get("alt.ru")) ?? "", en: str(form.get("alt.en")) ?? "" } : undefined,
  });

  const stored = await storeImage(new Uint8Array(await file.arrayBuffer()));
  try {
    const row = await mediaService.create(actor, {
      ...meta,
      path: stored.publicPath,
      kind: "image",
      mime: stored.mime,
      bytes: stored.bytes,
      width: stored.width,
      height: stored.height,
    });
    return { ...row, thumbPath: stored.thumbPath, processed: stored.processed };
  } catch (e) {
    await deleteStored(stored.publicPath); // don't leave orphans on validation errors
    throw e;
  }
}
