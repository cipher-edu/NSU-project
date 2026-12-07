/**
 * Idempotent: copies web-v2 SHOP_PHOTOS into local `products.images`, only for rows whose
 * images are empty or still an old static fallback (/images/shop/<id>.webp, /images/new/gl-*).
 * Run from karvon-admin: npx tsx --env-file=.env.local scripts/sync-shop-photos.ts
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

const dataDir = process.env.KARVON_SITE_DATA ?? path.resolve(process.cwd(), "../karvon/web-v2/src/data");
const { SHOP_PHOTOS } = (await import(pathToFileURL(path.join(dataDir, "flower-shop-photos.ts")).href)) as {
  SHOP_PHOTOS: Record<string, string>;
};

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
let n = 0;
for (const [slug, img] of Object.entries(SHOP_PHOTOS)) {
  const r = await client.query(
    `update products set images = array[$2]::text[]
      where slug = $1
        and images is distinct from array[$2]::text[]
        and (cardinality(images) = 0
             or (images[1] like '/images/shop/%' and images[1] not like '/images/shop/p/%')
             or images[1] like '/images/new/gl-%')`,
    [slug, img],
  );
  n += r.rowCount ?? 0;
}
console.log(`updated ${n} product rows`);
await client.end();
