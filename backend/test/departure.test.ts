import { describe, expect, it } from 'vitest';
import { planDeparture, type DepartureInput } from '../src/lib/departure';
import { sunTimes } from '../src/lib/sun';
import type { ForecastSeries } from '../src/sources/types';

const KEYLONG = { lat: 32.5716, lon: 77.032 };

/** Hourly series for 18 Dec 2026 with snow (cm) at given IST hours (value = total for the hour ending then) */
function series(snowAt: Record<number, number> = {}, hoursCovered = 48): ForecastSeries {
  const time: string[] = [];
  const snow: number[] = [];
  for (let h = 0; h < hoursCovered; h++) {
    const day = 18 + Math.floor(h / 24);
    time.push(`2026-12-${day}T${String(h % 24).padStart(2, '0')}:00:00+05:30`);
    snow.push(snowAt[h] ?? 0);
  }
  const nul = time.map(() => null);
  return {
    source: 'Open-Meteo forecast', fetched_at: '2026-12-18T06:00:00+05:30', elevation_m: 3100,
    hourly: { time, snowfall_cm: snow, temperature_c: nul, wind_kmh: nul, pressure_hpa: nul },
  };
}

const base = (o: Partial<DepartureInput> = {}): DepartureInput => ({
  roadVerdict: 'open',
  headline: 'Roads reported open',
  depart: '2026-12-18T08:00:00+05:30',
  hours: 4,
  forecast: series(),
  avalanche: { valid_until: '2026-12-18T17:30:00+05:30' },
  ...KEYLONG,
  ...o,
});

describe('sunTimes', () => {
  it('matches Open-Meteo for Keylong on 17 Dec 2026 (sunrise 07:17, sunset 17:18) within 3 minutes', () => {
    const s = sunTimes('2026-12-17', KEYLONG.lat, KEYLONG.lon)!;
    const mins = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
    expect(Math.abs(mins(s.sunrise) - (7 * 60 + 17))).toBeLessThanOrEqual(3);
    expect(Math.abs(mins(s.sunset) - (17 * 60 + 18))).toBeLessThanOrEqual(3);
    expect(s.sunset.endsWith('+05:30')).toBe(true);
  });
});

describe('planDeparture', () => {
  it('no snow, arrive in daylight: ok, leave before = sunset minus travel time', () => {
    const p = planDeparture(base());
    expect(p.plan).toBe('ok');
    expect(p.arrive).toBe('2026-12-18T12:00:00+05:30');
    expect(p.leave_before!.slice(11, 13)).toBe('13'); // sunset ~17:18 - 4 h
    expect(p.summary).toMatch(/^Leave before 1:\d\d PM to arrive before dark/);
  });

  it('heavy snow from 2 PM: leave before 10 AM for a 4 h drive', () => {
    const p = planDeparture(base({ forecast: series({ 15: 1.5, 16: 2 }) })); // hour ending 15:00 = 14:00-15:00
    expect(p.heavy_snow_from).toBe('2026-12-18T14:00:00+05:30');
    expect(p.leave_before).toBe('2026-12-18T10:00:00+05:30');
    expect(p.plan).toBe('ok'); // leaving 8 AM, arriving noon: before the snow
    expect(p.summary).toBe('Leave before 10:00 AM to arrive before heavy snow.');
  });

  it('arriving after heavy snow starts is risky, and says it is too late', () => {
    const p = planDeparture(base({ depart: '2026-12-18T11:00:00+05:30', forecast: series({ 15: 1.5 }) }));
    expect(p.plan).toBe('risky');
    expect(p.summary).toMatch(/^Too late to leave at 11:00 AM/);
    expect(p.reasons.some((r) => r.kind === 'snow')).toBe(true);
  });

  it('light snow during the drive is caution', () => {
    const p = planDeparture(base({ forecast: series({ 10: 0.3, 11: 0.4 }) }));
    expect(p.plan).toBe('caution');
    expect(p.snow_during_trip_cm).toBe(0.7);
  });

  it('arriving after sunset is caution', () => {
    const p = planDeparture(base({ depart: '2026-12-18T14:00:00+05:30' }));
    expect(p.plan).toBe('caution');
    expect(p.reasons.map((r) => r.kind)).toContain('dark');
  });

  it('a closed road means do not go, with no window invented', () => {
    const p = planDeparture(base({ roadVerdict: 'closed', headline: 'Rohtang Pass-Gramphu closed' }));
    expect(p.plan).toBe('closed');
    expect(p.leave_before).toBeNull();
  });

  it('no road report: unknown beats guessing', () => {
    const p = planDeparture(base({ roadVerdict: 'unknown' }));
    expect(p.plan).toBe('unknown');
    expect(p.summary).toMatch(/no current road report/);
  });

  it('no forecast for the arrival time: unknown', () => {
    expect(planDeparture(base({ forecast: null })).plan).toBe('unknown');
    expect(planDeparture(base({ forecast: series({}, 10) })).plan).toBe('unknown'); // ends 09:00, arrive 12:00
  });

  it('warns when the avalanche warning expires before arrival', () => {
    const p = planDeparture(base({ depart: '2026-12-18T15:00:00+05:30', hours: 3 }));
    expect(p.reasons.map((r) => r.kind)).toContain('avalanche_update');
  });

  it('warns about starting before sunrise', () => {
    const p = planDeparture(base({ depart: '2026-12-18T05:00:00+05:30' }));
    expect(p.plan).toBe('caution');
    expect(p.reasons.map((r) => r.kind)).toContain('before_sunrise');
  });
});
