import { ValidationError } from "./errors";

export type SortSpec = { field: string; dir: "asc" | "desc" };

export type ListQuery = {
  page: number;
  size: number;
  sort: SortSpec[];
  q?: string;
  /** filter[key]=value → { key: value }. Values are raw strings; comma means "any of". */
  filter: Record<string, string>;
  /** include soft-deleted rows (`?deleted=only|with`) */
  deleted?: "only" | "with";
};

export type ListQueryOptions = {
  /** API field names allowed in `sort` (e.g. ["createdAt","name"]). */
  sortable: readonly string[];
  /** API field names allowed in `filter[...]`. */
  filterable?: readonly string[];
  defaultSort?: string;
  defaultSize?: number;
  maxSize?: number;
  allowDeleted?: boolean;
};

export const MAX_PAGE_SIZE = 100;
const MAX_Q = 100;
const MAX_FILTER_VALUE = 200;

function int(raw: string | null, name: string, def: number, min: number, max: number): number {
  if (raw === null || raw === "") return def;
  if (!/^\d{1,9}$/.test(raw)) throw new ValidationError("So'rov parametri noto'g'ri", { [name]: "Butun son bo'lishi kerak" });
  const n = Number(raw);
  if (n < min) throw new ValidationError("So'rov parametri noto'g'ri", { [name]: `Kamida ${min}` });
  return Math.min(n, max);
}

export function parseSort(raw: string | null | undefined, sortable: readonly string[]): SortSpec[] {
  if (!raw) return [];
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length > 3) throw new ValidationError("So'rov parametri noto'g'ri", { sort: "Ko'pi bilan 3 ta maydon" });
  return parts.map((p) => {
    const desc = p.startsWith("-");
    const field = desc || p.startsWith("+") ? p.slice(1) : p;
    if (!sortable.includes(field)) {
      throw new ValidationError("So'rov parametri noto'g'ri", { sort: `Ruxsat etilmagan maydon: ${field.slice(0, 40)}` });
    }
    return { field, dir: desc ? "desc" : "asc" } as SortSpec;
  });
}

/** Parses `?page&size&sort&q&filter[x]` from URLSearchParams (or a plain record, for Server Actions). */
export function parseListQuery(input: URLSearchParams | Record<string, string | undefined>, opts: ListQueryOptions): ListQuery {
  const sp =
    input instanceof URLSearchParams
      ? input
      : new URLSearchParams(Object.entries(input).filter((e): e is [string, string] => typeof e[1] === "string"));
  const maxSize = Math.min(opts.maxSize ?? MAX_PAGE_SIZE, MAX_PAGE_SIZE);
  const page = int(sp.get("page"), "page", 1, 1, 100_000);
  const size = int(sp.get("size"), "size", opts.defaultSize ?? 20, 1, maxSize);
  const sort = parseSort(sp.get("sort") ?? opts.defaultSort, opts.sortable);

  const qRaw = sp.get("q")?.trim();
  const q = qRaw ? qRaw.slice(0, MAX_Q) : undefined;

  const filter: Record<string, string> = {};
  const filterable = opts.filterable ?? [];
  for (const [key, value] of sp) {
    const m = /^filter\[([A-Za-z0-9_]{1,40})\]$/.exec(key);
    if (!m) {
      if (key.startsWith("filter")) throw new ValidationError("So'rov parametri noto'g'ri", { [key.slice(0, 60)]: "Filtr formati: filter[maydon]=qiymat" });
      continue;
    }
    const field = m[1];
    if (!filterable.includes(field)) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${field}`]: "Bu maydon bo'yicha filtr yo'q" });
    if (value.length > MAX_FILTER_VALUE) throw new ValidationError("So'rov parametri noto'g'ri", { [`filter.${field}`]: "Juda uzun" });
    filter[field] = value;
  }

  let deleted: ListQuery["deleted"];
  const d = sp.get("deleted");
  if (d) {
    if (!opts.allowDeleted || (d !== "only" && d !== "with")) throw new ValidationError("So'rov parametri noto'g'ri", { deleted: "Ruxsat etilmagan qiymat" });
    deleted = d;
  }

  return { page, size, sort, q, filter, deleted };
}

/** Escape a user string for use inside ILIKE '%...%'. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
