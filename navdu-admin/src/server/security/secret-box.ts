/**
 * Maxfiy qiymatlarni (Telegram bot token) bazada shifrlab saqlash: AES-256-GCM, kalit = sha256(SECRET_BOX_KEY).
 * Production'da SECRET_BOX_KEY majburiy (fail-closed); faqat dev/test muhitida kalitsiz "plain:" ruxsat etiladi.
 * Qiymat hech qachon logga/API ga chiqmaydi.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const IV_LEN = 12;
const TAG_LEN = 16;

function key(): Buffer | null {
  const k = process.env.SECRET_BOX_KEY?.trim();
  return k ? createHash("sha256").update(k).digest() : null;
}

export const secretKeyConfigured = () => key() !== null;

export function seal(plain: string): string {
  const k = key();
  if (!k) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SECRET_BOX_KEY sozlanmagan — production muhitida maxfiy qiymatlarni shifrsiz saqlash taqiqlangan");
    }
    return `plain:${Buffer.from(plain, "utf8").toString("base64")}`;
  }
  const iv = randomBytes(IV_LEN);
  const c = createCipheriv("aes-256-gcm", k, iv, { authTagLength: TAG_LEN });
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${iv.toString("base64")}:${c.getAuthTag().toString("base64")}:${enc.toString("base64")}`;
}

/** null — shifr ochilmadi (kalit o'zgargan yoki buzilgan). */
export function open(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  try {
    if (sealed.startsWith("plain:")) {
      if (process.env.NODE_ENV === "production" && key() !== null) return null;
      return Buffer.from(sealed.slice(6), "base64").toString("utf8");
    }
    const parts = sealed.split(":");
    if (parts.length !== 4) return null;
    const [v, iv, tag, data] = parts;
    const k = key();
    if (v !== "v1" || !k) return null;
    const ivBuf = Buffer.from(iv, "base64");
    const tagBuf = Buffer.from(tag, "base64");
    if (ivBuf.length !== IV_LEN || tagBuf.length !== TAG_LEN) return null;
    const d = createDecipheriv("aes-256-gcm", k, ivBuf, { authTagLength: TAG_LEN });
    d.setAuthTag(tagBuf);
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
