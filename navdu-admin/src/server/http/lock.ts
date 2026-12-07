import { ConflictError, ValidationError } from "./errors";

/**
 * Optimistic lock check. `expected` is what the client sent (version int or updatedAt ISO),
 * `current` is the stored row. Throws 409 CONFLICT with the current version on mismatch.
 */
export function assertVersion(expected: number | string | Date | undefined | null, current: { version?: number | null; updatedAt?: Date | string | null }): void {
  if (expected === undefined || expected === null || expected === "") {
    throw new ValidationError("Versiya ko'rsatilmagan", { version: "Majburiy" });
  }
  if (typeof current.version === "number") {
    const exp = typeof expected === "number" ? expected : Number(expected);
    if (!Number.isInteger(exp)) throw new ValidationError("Versiya noto'g'ri", { version: "Butun son bo'lishi kerak" });
    if (exp !== current.version) throw new ConflictError(undefined, { currentVersion: current.version });
    return;
  }
  if (current.updatedAt) {
    const cur = new Date(current.updatedAt).getTime();
    const exp = new Date(expected as string | number | Date).getTime();
    if (Number.isNaN(exp)) throw new ValidationError("Versiya noto'g'ri", { version: "Sana noto'g'ri" });
    if (exp !== cur) throw new ConflictError(undefined, { currentUpdatedAt: new Date(cur).toISOString() });
    return;
  }
  // Row has neither — cannot lock; treat as programming error.
  throw new Error("assertVersion: row has no version/updatedAt");
}

/** Parses `If-Match` header (`"3"` or `W/"3"`) into a version number, if present. */
export function versionFromIfMatch(req: Request): number | undefined {
  const h = req.headers.get("if-match");
  if (!h) return undefined;
  const m = /^(?:W\/)?"?(\d{1,9})"?$/.exec(h.trim());
  return m ? Number(m[1]) : undefined;
}
