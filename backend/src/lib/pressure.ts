import type { ForecastSeries } from '../sources/types';
import { hoursBetween } from './time';
import { FORECAST_MAX_AGE_H } from './select';

/**
 * Feature 19: pressure-drop storm warning (pure function, unit-tested).
 *
 * A fast fall in air pressure usually means a storm system is coming. We look at the
 * Open-Meteo surface-pressure forecast for the next 48 hours and find the 3-hour fall
 * that is furthest beyond the usual fall for that time of day.
 *
 * Why "beyond the usual": air pressure also rises and falls every day on its own (the
 * atmospheric tide), lowest around 4 pm. Its top-to-bottom range is up to about 3 hPa in the
 * tropics and subtropics, but under 1 hPa in the UK, where the Met Office thresholds below
 * come from. At our mountain points the usual swing in the forecast is far bigger than the
 * tide alone: on 17 Dec 2026 the usual 3-hour change was up to 5 hPa down in the afternoon
 * (Leh) and 7 hPa up in the morning (Lahaul-Spiti, Ganderbal). Raw thresholds turned that
 * ordinary afternoon dip into a "warning". Indian forecasters have long corrected pressure changes for the
 * normal daily variation (S.N. Sen, Mausam 2(3), 1951). We do the same with what we have:
 *   1. For each hour of the day, the usual 3-hour change is the median of that change
 *      over the last 7 days and the 3 forecast days at this point (at least 5 days needed).
 *   2. The storm signal is the forecast 3-hour fall minus that usual fall.
 * This correction is our own method, not an official one. docs/SURVIVAL_MATHS.md shows it.
 *
 * Thresholds, applied to the storm signal, are the UK Met Office's pressure tendency terms
 * (https://weather.metoffice.gov.uk/guides/coast-and-sea/glossary):
 *   "falling quickly"       3.6 to 6.0 hPa in 3 hours  -> level "watch"
 *   "falling very rapidly"  more than 6.0 hPa in 3 hours -> level "warning"
 *
 * This is additive information. It does not change the verdict.
 */

export const STORM_WINDOW_H = 48;
export const FALL_QUICKLY_HPA = 3.6;
export const FALL_VERY_RAPIDLY_HPA = 6.0;
const MIN_PAIRS = 12; // fewer 3-hour comparisons than this = not enough forecast to judge
export const MIN_DAYS_FOR_USUAL = 5; // days of the same hour needed to know the usual fall
const H3 = 3 * 60 * 60 * 1000;

export type StormLevel = 'none' | 'watch' | 'warning' | 'unknown';

export interface StormWarning {
  level: StormLevel;
  /** forecast fall over the 3 hours that stand out most, hPa (positive = falling), or null */
  max_fall_hpa_3h: number | null;
  /** usual fall over those same 3 hours of the day at this point, hPa (negative = usually rises), or null */
  usual_fall_hpa_3h: number | null;
  /** max_fall_hpa_3h minus usual_fall_hpa_3h: the storm signal the level is based on, or null */
  beyond_usual_hpa_3h: number | null;
  /** start of that 3-hour fall (ISO, +05:30), or null */
  at: string | null;
  window_hours: number;
  text: string;
  source: string | null;
  as_of: string | null;
}

const unknown = (text: string, series: ForecastSeries | null): StormWarning => ({
  level: 'unknown',
  max_fall_hpa_3h: null,
  usual_fall_hpa_3h: null,
  beyond_usual_hpa_3h: null,
  at: null,
  window_hours: STORM_WINDOW_H,
  text,
  source: series?.source ?? null,
  as_of: series?.fetched_at ?? null,
});

export function stormWarning(series: ForecastSeries | null, ref: string, now: string): StormWarning {
  if (!series) return unknown('No pressure forecast available, so SnowHelp cannot say whether a storm is coming.', null);
  if (hoursBetween(series.fetched_at, now) > FORECAST_MAX_AGE_H)
    return unknown('The pressure forecast is out of date, so SnowHelp cannot say whether a storm is coming.', series);

  // All pressure readings we have: the past days, then the forecast
  const all = new Map<number, { p: number; hour: string; iso: string }>();
  const add = (times: string[], values: (number | null)[]) =>
    times.forEach((iso, i) => {
      const p = values[i];
      if (typeof p === 'number' && Number.isFinite(p)) all.set(Date.parse(iso), { p, hour: iso.slice(11, 13), iso });
    });
  if (series.pressure_history) add(series.pressure_history.time, series.pressure_history.pressure_hpa);
  add(series.hourly.time, series.hourly.pressure_hpa);

  // Usual 3-hour fall for each hour of the day (IST), from every day we have
  const samples = new Map<string, number[]>();
  for (const [t, a] of all) {
    const b = all.get(t + H3);
    if (!b) continue;
    const list = samples.get(a.hour) ?? [];
    list.push(a.p - b.p);
    samples.set(a.hour, list);
  }
  const usual = new Map<string, number>();
  for (const [hour, list] of samples) if (list.length >= MIN_DAYS_FOR_USUAL) usual.set(hour, median(list));

  const start = Date.parse(ref) - 60 * 60 * 1000;
  const end = start + (STORM_WINDOW_H + 1) * 60 * 60 * 1000;
  let best: { fall: number; usual: number; at: string } | null = null;
  let pairs = 0;
  for (const [t, a] of all) {
    if (t < start || t + H3 > end) continue;
    const b = all.get(t + H3);
    const u = usual.get(a.hour);
    if (!b || u === undefined) continue;
    pairs++;
    const fall = a.p - b.p;
    if (!best || fall - u > best.fall - best.usual) best = { fall, usual: u, at: a.iso };
  }
  if (!best || pairs < MIN_PAIRS)
    return unknown(
      'SnowHelp does not yet have enough days of pressure readings here to tell a storm from the usual daily change.',
      series,
    );

  const r1 = (x: number) => Math.round(x * 10) / 10;
  const fall = r1(best.fall);
  const usualFall = r1(best.usual);
  const beyond = r1(best.fall - best.usual);
  const level: StormLevel = beyond > FALL_VERY_RAPIDLY_HPA ? 'warning' : beyond >= FALL_QUICKLY_HPA ? 'watch' : 'none';
  const text =
    level === 'warning'
      ? `Pressure is forecast to fall very fast: ${fall} hPa in 3 hours, ${beyond} hPa more than the usual daily change. That often means a storm. Plan to be off high roads before then.`
      : level === 'watch'
        ? `Pressure is forecast to fall quickly: ${fall} hPa in 3 hours, ${beyond} hPa more than the usual daily change. Weather may turn. Check again before you set out.`
        : 'No sharp pressure drop beyond the usual daily change in the next 48 hours.';
  return {
    level,
    max_fall_hpa_3h: fall,
    usual_fall_hpa_3h: usualFall,
    beyond_usual_hpa_3h: beyond,
    at: best.at,
    window_hours: STORM_WINDOW_H,
    text,
    source: series.source,
    as_of: series.fetched_at,
  };
}

function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
