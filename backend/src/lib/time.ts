/** IST is UTC+05:30 with no daylight saving, so a fixed offset is correct. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** A moment as ISO 8601 with the +05:30 offset, e.g. 2026-12-17T06:30:00+05:30 */
export function nowIst(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + IST_OFFSET_MS);
  return ist.toISOString().replace(/\.\d{3}Z$/, '+05:30');
}

/** A date in IST as YYYY-MM-DD */
export function todayIst(at: Date = new Date()): string {
  return nowIst(at).slice(0, 10);
}

/** YYYY-MM-DD shifted by `days` */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addHours(iso: string, hours: number): string {
  return nowIst(new Date(Date.parse(iso) + hours * HOUR_MS));
}

/** "2026-12-17T05:00" (IST wall-clock, as Open-Meteo returns it) -> full ISO with offset */
export function istLocalToIso(local: string): string {
  return local.length === 16 ? `${local}:00+05:30` : `${local}+05:30`;
}

/** DGRE writes "16-12-2026" and "1700" -> 2026-12-16T17:00:00+05:30 */
export function dgreToIso(dmy: string, hhmm: string): string {
  const [d, m, y] = dmy.split('-');
  return `${y}-${m}-${d}T${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}:00+05:30`;
}

/**
 * The moment a status request is about: "now" if the date is today,
 * otherwise midday IST on that date.
 */
export function referenceTime(date: string, now: Date = new Date()): string {
  return date === todayIst(now) ? nowIst(now) : `${date}T12:00:00+05:30`;
}

export function hoursBetween(fromIso: string, toIso: string): number {
  return (Date.parse(toIso) - Date.parse(fromIso)) / HOUR_MS;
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
