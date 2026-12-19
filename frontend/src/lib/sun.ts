/**
 * Sunrise and sunset from the standard astronomical "sunrise equation", the same maths as
 * backend/src/lib/sun.ts (about ±2 minutes, flat horizon). Valleys lose the sun earlier,
 * so real daylight on the road is shorter, never longer. No data source: works offline.
 */
const RAD = Math.PI / 180;
const J2000 = 2451545;
const DAY_MS = 86_400_000;
const UNIX_EPOCH_JD = 2440587.5;

/** date = YYYY-MM-DD (IST day), lat/lon in degrees */
export function sunTimes(date: string, lat: number, lon: number): { sunrise: Date; sunset: Date } | null {
  const noonUtcJd = Date.parse(`${date}T12:00:00Z`) / DAY_MS + UNIX_EPOCH_JD;
  const n = Math.round(noonUtcJd - J2000 + 0.0008);
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jTransit = J2000 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);
  if (cosW < -1 || cosW > 1) return null;
  const w = Math.acos(cosW) / RAD;
  const toDate = (jd: number) => new Date(Math.round(((jd - UNIX_EPOCH_JD) * DAY_MS) / 60_000) * 60_000);
  return { sunrise: toDate(jTransit - w / 360), sunset: toDate(jTransit + w / 360) };
}

/** Today's date in India as YYYY-MM-DD */
export function istToday(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
