import type { Status } from '../types';

export type ConditionsLevel = 'calm' | 'care' | 'risky';

/**
 * SnowHelp's summary of the official avalanche level, official weather warnings and the
 * forecast. It never looks at roads, so it sits beside the road verdict and never replaces it.
 * Thresholds are SnowHelp's own (docs/VERDICT_RULES.md); every reason names its number.
 */
export function conditionsOf(s: Pick<Status, 'avalanche' | 'forecast' | 'storm_warning' | 'weather_warnings'>): { level: ConditionsLevel; reasons: string[] } | null {
  if (!s.avalanche && !s.forecast && !s.weather_warnings) return null;
  const risky: string[] = [];
  const care: string[] = [];
  const av = s.avalanche?.danger_level ?? 0;
  if (av >= 3) risky.push(`avalanche level ${av}`); else if (av === 2) care.push('avalanche level 2');
  const f = s.forecast;
  const snow = f?.snowfall_cm_24h ?? 0;
  if (snow >= 20) risky.push(`${snow} cm snow in 24 h`); else if (snow >= 5) care.push(`${snow} cm snow in 24 h`);
  const wind = f?.wind_max_kmh ?? 0;
  if (wind >= 60) risky.push(`wind up to ${Math.round(wind)} km/h`); else if (wind >= 40) care.push(`wind up to ${Math.round(wind)} km/h`);
  const low = f?.temp_min_c;
  if (low != null) { if (low <= -20) risky.push(`${Math.round(low)}°C lowest`); else if (low <= -10) care.push(`${Math.round(low)}°C lowest`); }
  if (s.storm_warning?.level === 'warning') risky.push('storm warning'); else if (s.storm_warning?.level === 'watch') care.push('storm watch');
  const ww = s.weather_warnings?.items ?? [];
  const severe = ww.filter((w) => /severe|extreme/i.test(w.severity ?? ''));
  if (severe.length) risky.push(`${severe.length} severe official warning${severe.length > 1 ? 's' : ''}`);
  else if (ww.length) care.push(`${ww.length} official warning${ww.length > 1 ? 's' : ''}`);
  if (risky.length) return { level: 'risky', reasons: [...risky, ...care] };
  if (care.length) return { level: 'care', reasons: care };
  return { level: 'calm', reasons: ['no official warning, light weather'] };
}

export const CONDITIONS_LABEL: Record<ConditionsLevel, string> = { calm: 'Calm', care: 'Some risk', risky: 'Risky' };
