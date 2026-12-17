import { describe, expect, it } from 'vitest';
import { stormWarning } from '../src/lib/pressure';
import type { ForecastSeries } from '../src/sources/types';

const NOW = '2026-12-17T10:00:00+05:30';
/** 72 hourly points from 17 Dec 00:00 IST with the given pressure function */
function series(pressure: (h: number) => number | null, fetched = '2026-12-17T09:00:00+05:30'): ForecastSeries {
  const time: string[] = [];
  const p: (number | null)[] = [];
  for (let h = 0; h < 72; h++) {
    const d = new Date(Date.parse('2026-12-17T00:00:00+05:30') + h * 3600_000);
    const ist = new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 19);
    time.push(`${ist}+05:30`);
    p.push(pressure(h));
  }
  const nulls = time.map(() => null);
  return {
    source: 'Open-Meteo forecast',
    fetched_at: fetched,
    elevation_m: 3000,
    hourly: { time, snowfall_cm: nulls, temperature_c: nulls, wind_kmh: nulls, pressure_hpa: p },
  };
}

describe('stormWarning', () => {
  it('says none for steady pressure', () => {
    const w = stormWarning(series(() => 700), NOW, NOW);
    expect(w.level).toBe('none');
    expect(w.max_fall_hpa_3h).toBe(0);
  });

  it('says watch for a fall of 3.6 to 6 hPa in 3 hours (Met Office "falling quickly")', () => {
    const w = stormWarning(series((h) => (h < 30 ? 700 : h < 33 ? 700 - (h - 29) * 1.5 : 695.5)), NOW, NOW);
    expect(w.level).toBe('watch');
    expect(w.max_fall_hpa_3h).toBe(4.5);
    expect(w.at).toBe('2026-12-18T05:00:00+05:30');
  });

  it('says warning for a fall of more than 6 hPa in 3 hours (Met Office "falling very rapidly")', () => {
    const w = stormWarning(series((h) => (h < 20 ? 700 : 700 - (h - 19) * 2.5)), NOW, NOW);
    expect(w.level).toBe('warning');
    expect(w.max_fall_hpa_3h).toBe(7.5);
    expect(w.text).toMatch(/storm/);
  });

  it('ignores a fall that is outside the next 48 hours', () => {
    const w = stormWarning(series((h) => (h < 62 ? 700 : 690)), NOW, NOW);
    expect(w.level).toBe('none');
  });

  it('is unknown, with a reason, when the forecast is missing, stale or thin', () => {
    expect(stormWarning(null, NOW, NOW).level).toBe('unknown');
    expect(stormWarning(series(() => 700, '2026-12-16T09:00:00+05:30'), NOW, NOW).level).toBe('unknown');
    const thin = stormWarning(series((h) => (h % 2 ? null : 700)), NOW, NOW);
    expect(thin.level).toBe('unknown');
    expect(thin.text).toMatch(/not cover enough/);
  });
});
