import type { ForecastSeries } from '../sources/types';
import { hoursBetween } from './time';
import { FORECAST_MAX_AGE_H } from './select';

/**
 * Feature 19: pressure-drop storm warning (pure function, unit-tested).
 *
 * A fast fall in air pressure usually means a storm system is coming. We look at the
 * Open-Meteo surface-pressure forecast for the next 48 hours from the reference time
 * and find the biggest fall over any 3 hours. The thresholds are the UK Met Office's
 * pressure tendency terms (https://weather.metoffice.gov.uk/guides/coast-and-sea/glossary):
 *   "falling quickly"       3.6 to 6.0 hPa in 3 hours  -> level "watch"
 *   "falling very rapidly"  more than 6.0 hPa in 3 hours -> level "warning"
 * Surface pressure at a mountain point is lower than at sea level, but a 3-hour change
 * is still a change, so the same thresholds apply.
 *
 * This is additive information. It does not change the verdict.
 */

export const STORM_WINDOW_H = 48;
export const FALL_QUICKLY_HPA = 3.6;
export const FALL_VERY_RAPIDLY_HPA = 6.0;
const MIN_PAIRS = 12; // fewer 3-hour comparisons than this = not enough forecast to judge

export type StormLevel = 'none' | 'watch' | 'warning' | 'unknown';

export interface StormWarning {
  level: StormLevel;
  /** biggest forecast fall over any 3 hours in the window, hPa (positive = falling), or null */
  max_fall_hpa_3h: number | null;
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

  const start = Date.parse(ref) - 60 * 60 * 1000;
  const end = start + (STORM_WINDOW_H + 1) * 60 * 60 * 1000;
  const byTime = new Map<number, number>();
  series.hourly.time.forEach((t, i) => {
    const p = series.hourly.pressure_hpa[i];
    const ms = Date.parse(t);
    if (typeof p === 'number' && Number.isFinite(p) && ms >= start && ms <= end) byTime.set(ms, p);
  });

  let best: { fall: number; at: number } | null = null;
  let pairs = 0;
  for (const [t, p] of byTime) {
    const later = byTime.get(t + 3 * 60 * 60 * 1000);
    if (later === undefined) continue;
    pairs++;
    const fall = p - later;
    if (!best || fall > best.fall) best = { fall, at: t };
  }
  if (!best || pairs < MIN_PAIRS)
    return unknown('The pressure forecast does not cover enough of the next 48 hours to judge.', series);

  const fall = Math.round(best.fall * 10) / 10;
  const at = series.hourly.time.find((t) => Date.parse(t) === best!.at) ?? null;
  const level: StormLevel = fall > FALL_VERY_RAPIDLY_HPA ? 'warning' : fall >= FALL_QUICKLY_HPA ? 'watch' : 'none';
  const text =
    level === 'warning'
      ? `Pressure is forecast to fall very fast (${fall} hPa in 3 hours). That often means a storm. Plan to be off high roads before then.`
      : level === 'watch'
        ? `Pressure is forecast to fall quickly (${fall} hPa in 3 hours). Weather may turn. Check again before you set out.`
        : 'No sharp pressure drop in the next 48 hours.';
  return {
    level,
    max_fall_hpa_3h: fall,
    at,
    window_hours: STORM_WINDOW_H,
    text,
    source: series.source,
    as_of: series.fetched_at,
  };
}
