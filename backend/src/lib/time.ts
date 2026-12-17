/** IST is UTC+05:30 with no daylight saving, so a fixed offset is correct. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Current time as ISO 8601 with the +05:30 offset, e.g. 2026-12-17T06:30:00+05:30 */
export function nowIst(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + IST_OFFSET_MS);
  return ist.toISOString().replace(/\.\d{3}Z$/, '+05:30');
}

/** Today's date in IST as YYYY-MM-DD */
export function todayIst(at: Date = new Date()): string {
  return nowIst(at).slice(0, 10);
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/** District slugs: lower-case letters and hyphens, e.g. lahaul-spiti */
export function isValidSlug(s: string): boolean {
  return /^[a-z]+(-[a-z]+)*$/.test(s) && s.length <= 40;
}
