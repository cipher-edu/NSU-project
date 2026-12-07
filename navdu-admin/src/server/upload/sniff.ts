/** Image type detection by magic bytes (the client's Content-Type and file name are NOT trusted). */

export type ImageType = { mime: "image/jpeg" | "image/png" | "image/webp" | "image/avif"; ext: "jpg" | "png" | "webp" | "avif" };

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));

export function sniffImage(b: Uint8Array): ImageType | null {
  if (b.length < 12) return null;
  // JPEG: FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: "image/png", ext: "png" };
  // WEBP: "RIFF" .... "WEBP"
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return { mime: "image/webp", ext: "webp" };
  // AVIF: ftyp box with major/compatible brand avif/avis
  if (ascii(b, 4, 4) === "ftyp") {
    const boxSize = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
    const end = Math.min(Math.max(boxSize, 16), b.length, 64);
    for (let i = 8; i + 4 <= end; i += 4) {
      const brand = ascii(b, i, 4);
      if (brand === "avif" || brand === "avis") return { mime: "image/avif", ext: "avif" };
    }
  }
  return null;
}

/** Relative storage key: YYYY/MM/<uuid>.<ext> — the only shape the file route will serve. */
export const STORAGE_KEY_RE = /^(\d{4})\/(0[1-9]|1[0-2])\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(-thumb)?\.(jpg|png|webp|avif)$/;

export const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
