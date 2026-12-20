import { describe, expect, it } from 'vitest';
import { pickAvalanche, pickRoads, summariseForecast } from '../src/lib/select';
import { buildStatus } from '../src/lib/status';
import { findDistrict } from '../src/lib/districts';
import type { AvalancheReading, ForecastSeries, RoadReport } from '../src/sources/types';

const reading = (issued: string, until: string, level = 2): AvalancheReading => ({
  level: 'yellow',
  danger_level: level as 2,
  above_m: 2900,
  source: 'DGRE Avalanche Warning Bulletin',
  bulletin_id: `x/${issued}`,
  issued_at: issued,
  valid_until: until,
  url: 'https://drdo.gov.in/x.pdf',
});

describe('pickAvalanche', () => {
  const b16 = reading('2026-12-16T17:00:00+05:30', '2026-12-17T17:00:00+05:30');
  const b17 = reading('2026-12-17T17:00:00+05:30', '2026-12-18T17:00:00+05:30');

  it('picks the bulletin valid at the reference time', () => {
    expect(pickAvalanche([b16, b17], '2026-12-17T10:00:00+05:30')).toBe(b16);
    expect(pickAvalanche([b16, b17], '2026-12-17T20:00:00+05:30')).toBe(b17);
  });
  it('carries the latest bulletin over after it expires, labelled as assumed', () => {
    const got = pickAvalanche([b16], '2026-12-17T18:00:00+05:30');
    expect(got?.danger_level).toBe(b16.danger_level);
    expect(got?.assumed_from).toBe(b16.issued_at.slice(0, 10));
  });

  it('stops carrying a bulletin over 72 hours after it expired', () => {
    expect(pickAvalanche([b16], '2026-12-21T18:00:00+05:30')).toBeNull();
  });
});

describe('pickRoads', () => {
  const report = (date: string, as_of: string, demo = false): RoadReport => ({
    district: 'shimla', date, as_of, source: 's', demo_data: demo, roads: [],
  });
  const demo = report('demo', '2026-12-17T15:00:00+05:30', true);

  it('prefers a fresh real report over demo data', () => {
    const real = report('2026-12-17', '2026-12-17T06:00:00+05:30');
    expect(pickRoads([demo, real], '2026-12-17', '2026-12-17T10:00:00+05:30')).toBe(real);
  });
  it('ignores a real report older than 24 hours', () => {
    const old = report('2026-12-16', '2026-12-16T06:00:00+05:30');
    expect(pickRoads([old], '2026-12-17', '2026-12-17T10:00:00+05:30')).toBeNull();
  });
  it('falls back to the labelled demo scenario', () => {
    expect(pickRoads([demo], '2026-12-17', '2026-12-17T10:00:00+05:30')).toBe(demo);
  });
});

function series(fetchedAt: string, snowPerHour = 0): ForecastSeries {
  const time: string[] = [];
  const start = Date.parse('2026-12-17T00:00:00+05:30');
  for (let h = 0; h < 72; h++) {
    const d = new Date(start + h * 3600_000 + 5.5 * 3600_000).toISOString();
    time.push(d.replace(/\.\d{3}Z$/, '+05:30'));
  }
  return {
    source: 'Open-Meteo forecast',
    fetched_at: fetchedAt,
    elevation_m: 2000,
    hourly: {
      time,
      snowfall_cm: time.map(() => snowPerHour),
      temperature_c: time.map((_, i) => -5 + (i % 24) / 2),
      wind_kmh: time.map(() => 12),
      pressure_hpa: time.map((_, i) => 800 - i * 0.1),
    },
  };
}

describe('summariseForecast', () => {
  const now = '2026-12-17T10:00:00+05:30';

  it('sums the next 24 hours', () => {
    const s = summariseForecast(series('2026-12-17T09:30:00+05:30', 0.5), now, now)!;
    expect(s.snow_next_24h).toBe(true);
    expect(s.snowfall_cm_24h).toBeGreaterThanOrEqual(12);
    expect(s.wind_max_kmh).toBe(12);
    expect(s.pressure_change_hpa_24h).toBeLessThan(0);
  });
  it('no snow means snow_next_24h is false', () => {
    expect(summariseForecast(series('2026-12-17T09:30:00+05:30'), now, now)!.snow_next_24h).toBe(false);
  });
  it('a stale forecast is treated as missing', () => {
    expect(summariseForecast(series('2026-12-16T09:00:00+05:30'), now, now)).toBeNull();
  });
  it('a date beyond the forecast is treated as missing', () => {
    expect(summariseForecast(series('2026-12-17T09:30:00+05:30'), '2026-12-25T12:00:00+05:30', now)).toBeNull();
  });
});

describe('buildStatus', () => {
  it('follows the frozen contract shape', () => {
    const now = new Date('2026-12-17T04:30:00Z'); // 10:00 IST
    const body = buildStatus(findDistrict('ganderbal')!, '2026-12-17', {
      avalanche: [{ ...reading('2026-12-16T17:00:00+05:30', '2026-12-17T17:00:00+05:30', 3), level: 'orange', above_m: 2700 }],
      roads: [],
      forecast: series('2026-12-17T09:30:00+05:30'),
    }, now);
    expect(body).toMatchObject({
      district: 'Ganderbal',
      state: 'Jammu & Kashmir',
      as_of: '2026-12-17T10:00:00+05:30',
      verdict: 'caution',
      headline: 'Avalanche danger Orange above 2700 m. No official road report: check with local police before you go',
      roads: [],
      reports: [],
      coverage: { complete: false },
    });
    expect(body.avalanche?.level).toBe('orange');
    expect(body.forecast?.source).toBe('Open-Meteo forecast');
  });
});
