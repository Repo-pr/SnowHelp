import { describe, expect, it } from 'vitest';
import { openMeteoUrl, toSeries, PAST_DAYS } from '../src/sources/openMeteo';

describe('Open-Meteo adapter', () => {
  it('asks for 3 forecast days and 7 past days', () => {
    const u = new URL(openMeteoUrl(34.15, 77.58));
    expect(u.searchParams.get('forecast_days')).toBe('3');
    expect(u.searchParams.get('past_days')).toBe(String(PAST_DAYS));
    expect(u.searchParams.get('hourly')).toContain('surface_pressure');
  });

  it('keeps the forecast from today on, and only the pressure of the past days', () => {
    const time = ['2026-12-16T22:00', '2026-12-16T23:00', '2026-12-17T00:00', '2026-12-17T01:00'];
    const s = toSeries(
      {
        elevation: 3500,
        hourly: {
          time,
          snowfall: [1, 2, 3, 4],
          temperature_2m: [-1, -2, -3, -4],
          wind_speed_10m: [5, 6, 7, 8],
          surface_pressure: [650, 651, 652, 653],
        },
      },
      '2026-12-17T09:00:00+05:30',
    )!;
    expect(s.hourly.time).toEqual(['2026-12-17T00:00:00+05:30', '2026-12-17T01:00:00+05:30']);
    expect(s.hourly.snowfall_cm).toEqual([3, 4]);
    expect(s.hourly.pressure_hpa).toEqual([652, 653]);
    expect(s.pressure_history).toEqual({
      time: ['2026-12-16T22:00:00+05:30', '2026-12-16T23:00:00+05:30'],
      pressure_hpa: [650, 651],
    });
  });

  it('has no history when Open-Meteo sends none', () => {
    const s = toSeries(
      { hourly: { time: ['2026-12-17T00:00'], snowfall: [0], temperature_2m: [0], wind_speed_10m: [0], surface_pressure: [700] } },
      '2026-12-17T09:00:00+05:30',
    )!;
    expect(s.pressure_history).toBeUndefined();
  });
});
