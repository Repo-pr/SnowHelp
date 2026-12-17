import { describe, expect, it } from 'vitest';
import { stormWarning, MIN_DAYS_FOR_USUAL } from '../src/lib/pressure';
import type { ForecastSeries } from '../src/sources/types';

const NOW = '2026-12-17T10:00:00+05:30';
const DAY0 = Date.parse('2026-12-17T00:00:00+05:30');
const iso = (ms: number) => `${new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 19)}+05:30`;

/**
 * Pressure for `pastDays` days before 17 Dec plus 72 forecast hours.
 * `pressure` gets the hour counted from 17 Dec 00:00 IST (negative = history).
 */
function series(
  pressure: (h: number) => number | null,
  { fetched = '2026-12-17T09:00:00+05:30', pastDays = 7 } = {},
): ForecastSeries {
  const time: string[] = [];
  const p: (number | null)[] = [];
  for (let h = 0; h < 72; h++) {
    time.push(iso(DAY0 + h * 3600_000));
    p.push(pressure(h));
  }
  const nulls = time.map(() => null);
  const s: ForecastSeries = {
    source: 'Open-Meteo forecast',
    fetched_at: fetched,
    elevation_m: 3000,
    hourly: { time, snowfall_cm: nulls, temperature_c: nulls, wind_kmh: nulls, pressure_hpa: p },
  };
  if (pastDays > 0) {
    const ht: string[] = [];
    const hp: (number | null)[] = [];
    for (let h = -24 * pastDays; h < 0; h++) {
      ht.push(iso(DAY0 + h * 3600_000));
      hp.push(pressure(h));
    }
    s.pressure_history = { time: ht, pressure_hpa: hp };
  }
  return s;
}

/** An exaggerated daily swing, 10 hPa top to bottom, lowest at 16:00: it falls up to 3.8 hPa in 3 hours */
const daily = (h: number) => 5 * Math.cos((2 * Math.PI * (((h % 24) + 24) % 24 - 4)) / 24);
/** A storm: pressure drops by `drop` hPa between forecast hours 29 and 32 (18 Dec 05:00 to 08:00) and stays down */
const storm = (drop: number) => (h: number) => (h <= 29 ? 0 : h >= 32 ? -drop : (-drop * (h - 29)) / 3);

describe('stormWarning', () => {
  it('says none for steady pressure', () => {
    const w = stormWarning(series(() => 700), NOW, NOW);
    expect(w.level).toBe('none');
    expect(w.max_fall_hpa_3h).toBe(0);
    expect(w.beyond_usual_hpa_3h).toBe(0);
  });

  it('does not warn for the usual daily swing alone, even when it falls more than 3.6 hPa in 3 hours', () => {
    const w = stormWarning(series((h) => 700 + daily(h)), NOW, NOW);
    expect(w.level).toBe('none');
    const raw = Math.max(...Array.from({ length: 24 }, (_, h) => daily(h) - daily(h + 3)));
    expect(raw).toBeGreaterThan(3.6); // the old rule would have said "watch" every afternoon
  });

  it('says watch when the fall is 3.6 to 6 hPa beyond the usual (Met Office "falling quickly")', () => {
    const w = stormWarning(series((h) => 700 + daily(h) + storm(4.5)(h)), NOW, NOW);
    expect(w.level).toBe('watch');
    expect(w.beyond_usual_hpa_3h).toBe(4.5);
    expect(w.at).toBe('2026-12-18T05:00:00+05:30');
    expect(w.max_fall_hpa_3h! - w.usual_fall_hpa_3h!).toBeCloseTo(4.5, 0);
  });

  it('says warning when the fall is more than 6 hPa beyond the usual (Met Office "falling very rapidly")', () => {
    const w = stormWarning(series((h) => 700 + daily(h) + storm(7.5)(h)), NOW, NOW);
    expect(w.level).toBe('warning');
    expect(w.beyond_usual_hpa_3h).toBe(7.5);
    expect(w.text).toMatch(/storm/);
    expect(w.text).toMatch(/usual daily change/);
  });

  it('ignores a fall that is outside the next 48 hours', () => {
    const w = stormWarning(series((h) => (h < 62 ? 700 : 690)), NOW, NOW);
    expect(w.level).toBe('none');
  });

  it('is unknown, with a reason, when the forecast is missing, stale, thin or has no past days', () => {
    expect(stormWarning(null, NOW, NOW).level).toBe('unknown');
    expect(stormWarning(series(() => 700, { fetched: '2026-12-16T09:00:00+05:30' }), NOW, NOW).level).toBe('unknown');
    const thin = stormWarning(series((h) => (h % 2 ? null : 700)), NOW, NOW);
    expect(thin.level).toBe('unknown');
    // A record saved before past days were fetched has only 3 days, fewer than needed
    expect(MIN_DAYS_FOR_USUAL).toBeGreaterThan(3);
    const noHistory = stormWarning(series(() => 700, { pastDays: 0 }), NOW, NOW);
    expect(noHistory.level).toBe('unknown');
    expect(noHistory.text).toMatch(/enough days/);
  });
});
