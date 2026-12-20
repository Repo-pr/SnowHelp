import type { AvalancheReading, ForecastSeries, ForecastSummary, RoadReport } from '../sources/types';
import { addDays, addHours, hoursBetween } from './time';

/**
 * Pure helpers that choose which stored record applies to a request.
 * Each returns null when nothing current exists. The verdict engine then
 * treats that piece as missing instead of guessing.
 */

/** Snowfall of at least this much in the next 24 h counts as "snow forecast" */
export const SNOW_THRESHOLD_CM = 1;
/** A real road report older than this is treated as missing */
export const ROAD_REPORT_MAX_AGE_H = 24;
/** A forecast fetched longer ago than this is treated as missing */
export const FORECAST_MAX_AGE_H = 12;

/**
 * The reading whose validity window contains `ref`. A level actually stated by
 * DGRE (bulletin or alert) beats an inferred "no alert = level 1"; among
 * those, the newest wins.
 */
export function pickAvalanche(readings: AvalancheReading[], ref: string): AvalancheReading | null {
  const t = Date.parse(ref);
  const valid = readings
    .filter((r) => Date.parse(r.issued_at) <= t && t <= Date.parse(r.valid_until))
    // The newest day's issue wins, whatever its level; within one day a stated level beats an inferred
    // one (the PDF and the SACHET alert of one bulletin can differ by minutes), then the latest
    .sort(
      (a, b) =>
        b.issued_at.slice(0, 10).localeCompare(a.issued_at.slice(0, 10)) ||
        Number(a.inferred ?? false) - Number(b.inferred ?? false) ||
        Date.parse(b.issued_at) - Date.parse(a.issued_at),
    );
  if (valid[0]) return valid[0];
  // Carry the latest bulletin over until a newer one arrives (labelled as assumed), for up to
  // CARRY_OVER_H after it ran out, so a district doesn't drop to "Check locally" between bulletins.
  const last = readings
    .filter((r) => Date.parse(r.issued_at) <= t && Date.parse(r.valid_until) < t && t - Date.parse(r.valid_until) <= CARRY_OVER_H * 3_600_000)
    .sort((a, b) => Date.parse(b.issued_at) - Date.parse(a.issued_at) || Number(a.inferred ?? false) - Number(b.inferred ?? false))[0];
  return last ? { ...last, assumed_from: last.issued_at.slice(0, 10) } : null;
}

/** How long after a bulletin runs out it is still carried over (labelled as assumed) */
export const CARRY_OVER_H = 72;

/**
 * A real report for the date (or the day before) that is under 24 h old at `ref`.
 * If there is none, fall back to the labelled demo scenario, if any.
 */
export function pickRoads(reports: RoadReport[], date: string, ref: string): RoadReport | null {
  const real = reports
    .filter((r) => !r.demo_data && (r.date === date || r.date === addDays(date, -1)))
    .filter((r) => {
      const age = hoursBetween(r.as_of, ref);
      return age >= 0 && age <= ROAD_REPORT_MAX_AGE_H;
    })
    .sort((a, b) => Date.parse(b.as_of) - Date.parse(a.as_of));
  if (real[0]) return real[0];
  return reports.find((r) => r.demo_data) ?? null;
}

/** Summarise the 24 hours starting at `ref`. Null if the forecast is stale or doesn't cover that window. */
export function summariseForecast(
  series: ForecastSeries | null,
  ref: string,
  now: string,
): ForecastSummary | null {
  if (!series) return null;
  if (hoursBetween(series.fetched_at, now) > FORECAST_MAX_AGE_H) return null;

  const start = Date.parse(ref) - 60 * 60 * 1000; // include the current hour
  const end = Date.parse(addHours(ref, 24));
  const idx = series.hourly.time
    .map((t, i) => [Date.parse(t), i] as const)
    .filter(([t]) => t > start && t <= end)
    .map(([, i]) => i);
  if (idx.length < 20) return null; // window not covered by the forecast

  const nums = (arr: (number | null)[]) =>
    idx.map((i) => arr[i]).filter((v): v is number => typeof v === 'number');
  const snow = nums(series.hourly.snowfall_cm);
  const temp = nums(series.hourly.temperature_c);
  const wind = nums(series.hourly.wind_kmh);
  const pFirst = series.hourly.pressure_hpa[idx[0]];
  const pLast = series.hourly.pressure_hpa[idx[idx.length - 1]];

  const snowfall = Math.round(snow.reduce((a, b) => a + b, 0) * 10) / 10;
  return {
    snow_next_24h: snowfall >= SNOW_THRESHOLD_CM,
    snowfall_cm_24h: snowfall,
    temp_min_c: temp.length ? Math.min(...temp) : null,
    wind_max_kmh: wind.length ? Math.max(...wind) : null,
    pressure_change_hpa_24h:
      typeof pFirst === 'number' && typeof pLast === 'number' ? Math.round((pLast - pFirst) * 10) / 10 : null,
    source: series.source,
    as_of: series.fetched_at,
  };
}
