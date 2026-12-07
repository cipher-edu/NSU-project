import { route } from "@/server/http/handler";
import { NotFoundError } from "@/server/http/errors";
import { openFile } from "@/server/upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams an uploaded file from UPLOAD_DIR (outside public/). Only keys shaped YYYY/MM/<uuid>[-thumb].<ext>.
 * Files are immutable (uuid names) → long cache.
 */
export const GET = route<{ path: string[] }>(async ({ params }) => {
  const segs = Array.isArray(params.path) ? params.path : [];
  const f = await openFile(segs.join("/"));
  if (!f) throw new NotFoundError();
  return new Response(f.stream, {
    status: 200,
    headers: {
      "Content-Type": f.mime,
      "Content-Length": String(f.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Last-Modified": f.mtime.toUTCString(),
    },
  });
});
