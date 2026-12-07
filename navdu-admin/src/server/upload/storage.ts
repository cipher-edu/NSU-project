/**
 * Local file storage OUTSIDE public/: UPLOAD_DIR (default ./uploads)/YYYY/MM/<uuid>.<ext>.
 * Public URL: /uploads/<key> (rewritten to /api/v1/public/files/<key>) — see docs/API.md.
 * sharp (installed as Next's optional dep) is used only if loadable: dimensions + EXIF strip/rotate + webp thumb.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { PayloadTooLargeError, UnsupportedMediaTypeError } from "../http/errors";
import { MAX_UPLOAD_BYTES, MIME_BY_EXT, sniffImage, STORAGE_KEY_RE, type ImageType } from "./sniff";

export const PUBLIC_PREFIX = "/uploads/";

export function uploadRoot(): string {
  return path.resolve(process.env.UPLOAD_DIR || "uploads");
}

type SharpFn = (typeof import("sharp"))["default"];
let sharpPromise: Promise<SharpFn | null> | null = null;
function loadSharp(): Promise<SharpFn | null> {
  sharpPromise ??= import("sharp").then((m) => ((m as { default?: SharpFn }).default ?? (m as unknown as SharpFn))).catch(() => null);
  return sharpPromise;
}

export type StoredFile = {
  key: string;
  publicPath: string;
  thumbPath: string | null;
  mime: ImageType["mime"];
  bytes: number;
  width: number | null;
  height: number | null;
  processed: boolean;
};

const MAX_PIXELS = 80_000_000; // decompression-bomb guard

/** Validates (size + magic bytes) and stores an image. Returns storage info; nothing is written on failure. */
export async function storeImage(data: Uint8Array, now = new Date()): Promise<StoredFile> {
  if (data.byteLength === 0) throw new UnsupportedMediaTypeError("Fayl bo'sh");
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new PayloadTooLargeError("Fayl hajmi 10 MB dan oshmasligi kerak");
  const type = sniffImage(data);
  if (!type) throw new UnsupportedMediaTypeError("Faqat JPEG, PNG, WebP yoki AVIF rasm yuklash mumkin");

  let out: Uint8Array = data;
  let width: number | null = null;
  let height: number | null = null;
  let thumb: Uint8Array | null = null;
  let processed = false;
  const sharp = await loadSharp();
  if (!sharp && process.env.NODE_ENV === "production") {
    throw new UnsupportedMediaTypeError("Rasmni qayta ishlash moduli (sharp) mavjud emas");
  }
  if (sharp) {
    try {
      const img = sharp(data, { limitInputPixels: MAX_PIXELS, failOn: "error" });
      const meta = await img.metadata();
      if (!meta.width || !meta.height) throw new Error("no dims");
      // re-encode in the same format: applies EXIF orientation and strips metadata (GPS etc.)
      const rotated = sharp(data, { limitInputPixels: MAX_PIXELS }).rotate();
      const enc =
        type.ext === "jpg"
          ? rotated.jpeg({ quality: 88, mozjpeg: true })
          : type.ext === "png"
            ? rotated.png({ compressionLevel: 9 })
            : type.ext === "webp"
              ? rotated.webp({ quality: 88 })
              : rotated.avif({ quality: 60 });
      const { data: buf, info } = await enc.toBuffer({ resolveWithObject: true });
      out = new Uint8Array(buf);
      width = info.width;
      height = info.height;
      thumb = new Uint8Array(await sharp(out, { limitInputPixels: MAX_PIXELS }).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer());
      processed = true;
    } catch {
      throw new UnsupportedMediaTypeError("Rasmni o'qib bo'lmadi (fayl buzilgan yoki juda katta)");
    }
  }

  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const id = randomUUID();
  const key = `${yyyy}/${mm}/${id}.${type.ext}`;
  const dir = path.join(uploadRoot(), yyyy, mm);
  await mkdir(dir, { recursive: true, mode: 0o750 });
  const target = path.join(dir, `${id}.${type.ext}`);
  const tmp = `${target}.part`;
  await writeFile(tmp, out, { mode: 0o640, flag: "wx" });
  await rename(tmp, target);
  let thumbPath: string | null = null;
  if (thumb) {
    await writeFile(path.join(dir, `${id}-thumb.webp`), thumb, { mode: 0o640, flag: "wx" });
    thumbPath = `${PUBLIC_PREFIX}${yyyy}/${mm}/${id}-thumb.webp`;
  }
  return { key, publicPath: `${PUBLIC_PREFIX}${key}`, thumbPath, mime: type.mime, bytes: out.byteLength, width, height, processed };
}

/** Resolves a storage key to an absolute path, or null if the key is not a valid upload key (path traversal safe). */
export function resolveKey(key: string): string | null {
  if (!STORAGE_KEY_RE.test(key)) return null;
  const root = uploadRoot();
  const abs = path.resolve(root, key);
  if (!abs.startsWith(root + path.sep)) return null;
  return abs;
}

export async function openFile(key: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number; mime: string; mtime: Date } | null> {
  const abs = resolveKey(key);
  if (!abs) return null;
  try {
    const st = await stat(abs);
    if (!st.isFile()) return null;
    const ext = key.slice(key.lastIndexOf(".") + 1);
    return { stream: Readable.toWeb(createReadStream(abs)) as ReadableStream<Uint8Array>, size: st.size, mime: MIME_BY_EXT[ext], mtime: st.mtime };
  } catch {
    return null;
  }
}

export async function deleteStored(publicPath: string): Promise<void> {
  if (!publicPath.startsWith(PUBLIC_PREFIX)) return;
  const key = publicPath.slice(PUBLIC_PREFIX.length);
  const abs = resolveKey(key);
  if (abs) await unlink(abs).catch(() => {});
  const thumb = resolveKey(key.replace(/\.(jpg|png|webp|avif)$/, "-thumb.webp"));
  if (thumb) await unlink(thumb).catch(() => {});
}
