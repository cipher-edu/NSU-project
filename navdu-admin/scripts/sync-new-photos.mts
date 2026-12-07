/**
 * Idempotent: egasining yangi suratlari (2026-12) — web-v2/src/data dan o'qiydi va DB'dagi
 * eski yo'llarni FAQAT joriy qiymat eski yo'lga teng bo'lsa almashtiradi (egasi tahrirlari saqlanadi).
 *   - hotels.hero_image, hotel_tariffs.image (bo'sh bo'lsa), hotel_photos (hotel bo'limi — faqat hammasi eski demo bo'lsa; restoran — eski yo'l bo'lsa)
 *   - pages.blocks: "/" heroSlider slaydlari, intro "vista" kadri, "Kuningizni rejalang" kartalari;
 *     /bog, /issiqxona, /aloqa, /dasturlar pageHero rasmi (+ alt, agar eski alt bo'lsa)
 *   - gallery_photos: yangi k-* suratlar qo'shiladi (src bo'yicha, bor bo'lsa tegilmaydi); birinchi marta
 *     qo'shilganda tartib: yangi suratlar (gallery.ts tartibida) birinchi, eski kadrlar keyin
 * Ishlatish (karvon-admin ichida): npx tsx --env-file=.env.local scripts/sync-new-photos.mts
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

type Loc = { uz: string; ru: string; en: string };
type Photo = { src: string; w: number; h: number; alt: Loc; label: Loc; demo?: boolean; pos?: string };
type Hotel = { slug: string; hero: Photo; photos: Photo[]; plans: { id: string; image?: Photo; photos?: Photo[] }[]; restaurant: { image?: Photo } };

const dataDir = process.env.KARVON_SITE_DATA ?? path.resolve(process.cwd(), "../karvon/web-v2/src/data");
const load = async <T,>(f: string) => (await import(pathToFileURL(path.join(dataDir, f)).href)) as T;
const { hotels } = await load<{ hotels: Hotel[] }>("hotels.ts");
const { GALLERY } = await load<{ GALLERY: { src: string; thumb: string; w: number; h: number; ch: string; cap?: { alt: Loc; location: Loc; credit?: string } }[] }>("gallery.ts");
const { trAlt } = await load<{ trAlt: (l: "ru" | "en", s: string) => string }>("i18n-alt.ts");

const OLD_FACADE = "/images/partners/zarafshon-golden.webp";
const OLD_REST = "/images/partners/zgg-restaurant.webp";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const log: string[] = [];
try {
  await client.query("begin");
  for (const h of hotels) {
    const row = await client.query<{ id: string; tenant_id: string }>("select id, tenant_id from hotels where slug = $1", [h.slug]);
    if (!row.rowCount) continue;
    const { id: hotelId, tenant_id: tenantId } = row.rows[0];

    const r1 = await client.query("update hotels set hero_image = $2, hero_alt = $3 where id = $1 and hero_image = $4", [hotelId, h.hero.src, h.hero.alt, OLD_FACADE]);
    log.push(`hotels.hero_image: ${r1.rowCount}`);

    for (const p of h.plans) {
      if (!p.image) continue;
      const r = await client.query(
        "update hotel_tariffs set image = $3, image_alt = $4, image_position = $5 where hotel_id = $1 and code = $2 and image is null",
        [hotelId, p.id, p.image.src, p.image.alt, p.image.pos ?? null],
      );
      log.push(`tariff ${p.id}: ${r.rowCount}`);
      // tarif mini-galereyasi: faqat tarifda hali hech qanday surat bo'lmasa (egasi qo'shgan/o'chirgan bo'lsa tegilmaydi)
      const tr = await client.query<{ id: string }>("select id from hotel_tariffs where hotel_id = $1 and code = $2", [hotelId, p.id]);
      const tariffId = tr.rows[0]?.id;
      if (!tariffId) continue;
      const have = await client.query("select 1 from hotel_photos where hotel_id = $1 and section = 'tariff' and tariff_id = $2 limit 1", [hotelId, tariffId]);
      if (have.rowCount) {
        log.push(`tariff ${p.id} photos: already set, skipped`);
        continue;
      }
      const set = [...(p.image ? [p.image] : []), ...(p.photos ?? [])];
      for (const [i, x] of set.entries()) {
        await client.query(
          `insert into hotel_photos (tenant_id, hotel_id, section, tariff_id, src, width, height, alt, label, is_demo, sort_order)
           values ($1, $2, 'tariff', $3, $4, $5, $6, $7, $8, false, $9)`,
          [tenantId, hotelId, tariffId, x.src, x.w, x.h, x.alt, x.label, i],
        );
      }
      log.push(`tariff ${p.id} photos: inserted ${set.length}`);
    }

    // galereya: faqat hamma suratlar hali eski demo (is_demo + /images/partners/...) bo'lsa almashtiriladi
    const g = await client.query<{ src: string; is_demo: boolean }>("select src, is_demo from hotel_photos where hotel_id = $1 and section = 'hotel'", [hotelId]);
    const allOldDemo = g.rows.every((x) => x.is_demo && x.src.startsWith("/images/partners/"));
    // 1-versiya (oldingi ishga tushirish) qo'ygan 8 surat aynan o'zgarmagan bo'lsa — yangi tartib bilan almashtiriladi
    const V1 = ["reception", "lobby", "pano-blue", "corridor", "suite-kitchen", "room-twin-2", "entrance-night", "chandelier"].map((n) => `/images/new/k-hotel-${n}.webp`);
    const cur = g.rows.map((x) => x.src).sort().join("|");
    const isV1 = cur === [...V1].sort().join("|");
    const isNow = cur === h.photos.map((x) => x.src).sort().join("|");
    if (!isNow && (allOldDemo || isV1)) {
      await client.query("delete from hotel_photos where hotel_id = $1 and section = 'hotel'", [hotelId]);
      for (const [i, p] of h.photos.entries()) {
        await client.query(
          `insert into hotel_photos (tenant_id, hotel_id, section, src, width, height, alt, label, is_demo, sort_order)
           values ($1, $2, 'hotel', $3, $4, $5, $6, $7, $8, $9)`,
          [tenantId, hotelId, p.src, p.w, p.h, p.alt, p.label, !!p.demo, i],
        );
      }
      log.push(`hotel_photos(hotel): replaced with ${h.photos.length}`);
    } else log.push(isNow ? "hotel_photos(hotel): up to date" : "hotel_photos(hotel): edited by owner, skipped");

    const ri = h.restaurant.image;
    if (ri) {
      const r = await client.query(
        `update hotel_photos set src = $2, width = $3, height = $4, alt = $5, label = $6, is_demo = $7
          where hotel_id = $1 and section = 'restaurant' and src = $8`,
        [hotelId, ri.src, ri.w, ri.h, ri.alt, ri.label, !!ri.demo, OLD_REST],
      );
      log.push(`hotel_photos(restaurant): ${r.rowCount}`);
    }
  }

  // sahifa bloklari: eski rasm → yangi (alt faqat eski bo'lsa)
  const L = (uz: string): Loc => ({ uz, ru: trAlt("ru", uz), en: trAlt("en", uz) });
  type Swap = { from: string; to: string; altFrom?: string[]; alt?: Loc; key?: "image" | "img"; altKey?: "alt" | "imageAlt"; when?: (o: Record<string, unknown>) => boolean };
  const isSlide = (o: Record<string, unknown>) => typeof o.index === "string" && "titleBefore" in o;
  const pageSwaps: Record<string, Swap[]> = {
    "/": [
      {
        from: "/images/new/playground-out.webp", to: "/images/new/k-park-ny-tree-2.webp",
        altFrom: ["Rangli maysazorli bolalar maydonchasi va oilaviy dam olish zonasi"],
        alt: { uz: "Bolalar maydonchasi yonidagi katta Yangi yil archasi", ru: "Большая новогодняя ёлка у детской площадки Malik Karvon", en: "Big New Year tree by the Malik Karvon playground" },
      },
      // slayderdagi boshqa slaydlar (faqat heroSlider slaydlari — nightMoment foni tegilmaydi)
      { when: isSlide, from: "/images/galereya/new-facade.webp", to: "/images/new/k-park-entrance-ny.webp", altFrom: ["Malik Karvon Family Park havodan ko‘rinishi: issiqxonalar va bolalar maydonchasi"], alt: L("Malik Karvon Family Park bosh kirishi, Yangi yil ravog‘i") },
      { when: isSlide, from: "/images/new/garden-stream.webp", to: "/images/new/k-gh-ny-tree.webp", altFrom: ["Malik Karvon innovatsion issiqxonalar majmuasi va gullar olami"], alt: L("Issiqxona ichidagi Yangi yil archasi") },
      { when: isSlide, from: "/images/park/facade-night.webp", to: "/images/new/k-park-gate-ny.webp", altFrom: ["Malik Karvon tungi kirish ravoqi va chiroqlar shousi"], alt: L("Golden Eco Park darvozasi, bayram bezaklari") },
      // intro "vista" kadri
      { from: "/images/new/lantern-garden.webp", to: "/images/new/k-gh-flower-balls.webp", altKey: "imageAlt", altFrom: ["Malik Karvon yopiq bog‘i: fonuslar va gullar"], alt: L("Issiqxona shiftidagi rang-barang gul sharlari") },
      // "Kuningizni rejalang" kartalari
      { key: "img", from: "/images/new/greenhouse-hall.webp", to: "/images/new/k-gh-celosia.webp" },
      { key: "img", from: "/images/new/vr-zone.webp", to: "/images/new/k-vr-hall.webp" },
    ],
    "/bog": [{ from: "/images/park/hero.webp", to: "/images/new/k-park-gate-ny.webp", altFrom: ["Malik Karvon Family Park havodan ko‘rinishi"], alt: L("Golden Eco Park darvozasi, bayram bezaklari") }],
    "/issiqxona": [{ from: "/images/park/greenhouse-aerial.webp", to: "/images/new/k-gh-flower-balls.webp", altFrom: ["Malik Karvon issiqxonalari va botanika majmuasi havodan"], alt: L("Issiqxona shiftidagi rang-barang gul sharlari") }],
    "/aloqa": [{ from: "/images/park/overview.webp", to: "/images/new/k-park-entrance-ny.webp", altFrom: ["Malik Karvon Family Park kunduzgi fasadi"], alt: L("Malik Karvon Family Park bosh kirishi") }],
    "/dasturlar": [{ from: "/images/park/facade-night.webp", to: "/images/new/k-ny-stage.webp", altFrom: ["Malik Karvon tungi kirish ravoqi"], alt: L("Yangi yil archalari bilan bezatilgan sahna") }],
  };
  const arrSwaps: Record<string, Record<string, string>> = {
    "/issiqxona": { "/images/greenhouse/golubika.webp": "/images/new/k-gh-celosia.webp", "/images/greenhouse/limon.webp": "/images/new/k-flower-ball-peach.webp" },
  };
  for (const [slug, swaps] of Object.entries(pageSwaps)) {
    const p = await client.query<{ id: string; blocks: unknown[] }>("select id, blocks from pages where slug = $1", [slug]);
    if (!p.rowCount) continue;
    let n = 0;
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      for (const s of swaps) {
        const key = s.key ?? "image";
        const altKey = s.altKey ?? "alt";
        if (o[key] === s.from && (!s.when || s.when(o))) {
          o[key] = s.to;
          n++;
          const a = o[altKey] as Loc | string | undefined;
          const uz = typeof a === "string" ? a : a?.uz;
          if (s.alt && uz && s.altFrom?.includes(uz)) o[altKey] = typeof a === "string" ? s.alt.uz : { ...a, ...s.alt };
        }
      }
      // pageHero kollaj rasmlari (string massiv): faqat eski yo'l bo'lsa
      const arr = arrSwaps[slug];
      if (arr && Array.isArray(o.images)) o.images = (o.images as unknown[]).map((x) => (typeof x === "string" && arr[x] ? (n++, arr[x]) : x));
      Object.values(o).forEach(walk);
    };
    const blocks = p.rows[0].blocks;
    walk(blocks);
    if (n) await client.query("update pages set blocks = $2::jsonb where id = $1", [p.rows[0].id, JSON.stringify(blocks)]);
    log.push(`pages ${slug}: ${n}`);
    // sayt eng so'nggi NASHR qilingan snapshotni o'qiydi — o'shani ham (faqat eski yo'l bo'lsa) yangilaymiz
    const v = await client.query<{ id: string; blocks: unknown[] }>(
      "select id, blocks from page_versions where page_id = $1 and status = 'published' order by version desc limit 1",
      [p.rows[0].id],
    );
    if (v.rowCount) {
      n = 0;
      const vb = v.rows[0].blocks;
      walk(vb);
      if (n) await client.query("update page_versions set blocks = $2::jsonb where id = $1", [v.rows[0].id, JSON.stringify(vb)]);
      log.push(`page_versions ${slug}: ${n}`);
    }
  }
  // galereya: yangi suratlarni qo'shish (src unikal — bor bo'lsa tegilmaydi)
  const fresh = GALLERY.filter((g) => g.src.startsWith("/images/new/k-"));
  const had = await client.query<{ n: string }>("select count(*) n from gallery_photos where src like '/images/new/k-%'");
  let added = 0;
  for (const g of fresh) {
    const r = await client.query(
      `insert into gallery_photos (src, thumb, width, height, chapter, alt, location, credit, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 0) on conflict (src) do nothing`,
      [g.src, g.thumb, g.w, g.h, g.ch, g.cap?.alt ?? null, g.cap?.location ?? null, g.cap?.credit ?? null],
    );
    added += r.rowCount ?? 0;
  }
  log.push(`gallery_photos: +${added}`);
  // tartib faqat birinchi marta (avval k-* yo'q edi): yangilar gallery.ts tartibida, keyin eski kadrlar o'z tartibida
  if (Number(had.rows[0].n) === 0 && added) {
    const all = await client.query<{ id: string; src: string }>("select id, src from gallery_photos order by sort_order, created_at");
    const pos = new Map(fresh.map((g, i) => [g.src, i]));
    const sorted = [...all.rows.filter((x) => pos.has(x.src)).sort((a, b) => pos.get(a.src)! - pos.get(b.src)!), ...all.rows.filter((x) => !pos.has(x.src))];
    for (const [i, x] of sorted.entries()) await client.query("update gallery_photos set sort_order = $2 where id = $1", [x.id, i]);
    log.push(`gallery_photos: reordered ${sorted.length}`);
  }
  await client.query("commit");
} catch (e) {
  await client.query("rollback");
  throw e;
} finally {
  await client.end();
}
console.log(log.join("\n"));
