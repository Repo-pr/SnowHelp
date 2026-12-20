import { describe, expect, it } from 'vitest';
import { assess, planDeparture, type DayPicture, type DepartureContext } from '../src/lib/departure';
import { sunTimes } from '../src/lib/sun';
import type { ForecastSeries } from '../src/sources/types';

const KEYLONG = { lat: 32.5716, lon: 77.032 };
const NOW = '2026-12-18T06:00:00+05:30';

/** Hourly series from 18 Dec 00:00 IST. snowAt[h] = cm in the hour ENDING at hour h (Open-Meteo convention) */
function series(snowAt: Record<number, number> = {}, hoursCovered = 72, fetched = NOW): ForecastSeries {
  const time: string[] = [];
  const snow: number[] = [];
  for (let h = 0; h < hoursCovered; h++) {
    time.push(`2026-12-${18 + Math.floor(h / 24)}T${String(h % 24).padStart(2, '0')}:00:00+05:30`);
    snow.push(snowAt[h] ?? 0);
  }
  const nul = time.map(() => null);
  return { source: 'Open-Meteo forecast', fetched_at: fetched, elevation_m: 3100, hourly: { time, snowfall_cm: snow, temperature_c: nul, wind_kmh: nul, pressure_hpa: nul } };
}

const openDay: DayPicture = {
  roads: [{ name: 'NH-3', status: 'open', reason: null }],
  roadsAreDemo: false,
  avalanche: { danger_level: 1, level: 'green', above_m: null, valid_until: '2026-12-19T17:30:00+05:30' },
  avalancheCovered: true,
};

const ctx = (o: Partial<DepartureContext> = {}, day: Partial<DayPicture> = {}): DepartureContext => ({
  now: NOW,
  day: () => ({ ...openDay, ...day }),
  forecast: series(),
  ...KEYLONG,
  ...o,
});

const at = (hhmm: string, d = 18) => `2026-12-${d}T${hhmm}:00+05:30`;

describe('sunTimes', () => {
  it('matches Open-Meteo for Keylong on 17 Dec 2026 (sunrise 07:17, sunset 17:18) within 3 minutes', () => {
    const s = sunTimes('2026-12-17', KEYLONG.lat, KEYLONG.lon)!;
    const mins = (x: string) => Number(x.slice(11, 13)) * 60 + Number(x.slice(14, 16));
    expect(Math.abs(mins(s.sunrise) - (7 * 60 + 17))).toBeLessThanOrEqual(3);
    expect(Math.abs(mins(s.sunset) - (17 * 60 + 18))).toBeLessThanOrEqual(3);
  });
});

describe('assess: one departure', () => {
  it('daylight, no snow, official open road, soon: open with high confidence', () => {
    const a = assess(ctx(), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('open');
    expect(a.confidence).toBe('high');
    expect(a.arrive).toBe(at('12:00'));
  });

  it('heavy snow before arrival: likely closed, explained', () => {
    const a = assess(ctx({ forecast: series({ 11: 2, 12: 2 }) }), at('08:00'), 240); // snow 10:00-12:00
    expect(a.verdict_on_arrival).toBe('closed');
    expect(a.reasons.find((r) => r.kind === 'heavy_snow')!.text).toMatch(/from 10:00 AM, before you arrive at 12:00 PM/);
    expect(a.summary).toMatch(/^Likely closed or blocked by snow/);
  });

  it('heavy snow that stopped less than 6 hours before arrival still counts (roads not cleared)', () => {
    const a = assess(ctx({ forecast: series({ 9: 2 }) }), at('10:00'), 120); // snow 08:00-09:00, arrive 12:00
    expect(a.verdict_on_arrival).toBe('closed');
    expect(a.reasons.map((r) => r.kind)).toContain('recent_snow');
  });

  it('light snow during the drive: caution', () => {
    const a = assess(ctx({ forecast: series({ 10: 0.3 }) }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('caution');
    expect(a.snow_during_trip_cm).toBe(0.3);
  });

  it('arriving after sunset: caution, dark reason', () => {
    const a = assess(ctx(), at('14:00'), 240);
    expect(a.verdict_on_arrival).toBe('caution');
    expect(a.reasons.find((r) => r.kind === 'dark')!.text).toMatch(/arrive after sunset/);
  });

  it('starting before sunrise: caution', () => {
    expect(assess(ctx(), at('05:00'), 120).reasons.map((r) => r.kind)).toContain('dark');
  });

  it('an officially closed road stays closed, high confidence when the report is official', () => {
    const a = assess(ctx({}, { roads: [{ name: 'Rohtang Pass', status: 'closed', reason: 'snow' }] }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('closed');
    expect(a.confidence).toBe('high');
    expect(a.summary).toBe('Closed now. Do not go.');
  });

  it('no road report but an official avalanche reading: caution, low confidence', () => {
    const a = assess(ctx({}, { roads: null }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('caution');
    expect(a.confidence).toBe('low');
  });

  it('no road report and no avalanche reading: unknown', () => {
    const a = assess(ctx({}, { roads: null, avalanche: null, avalancheCovered: false }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('unknown');
  });

  it('demo road data never gives open: caution at most, low confidence, and says so', () => {
    const a = assess(ctx({}, { roadsAreDemo: true }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('caution');
    expect(a.confidence).toBe('low');
    expect(a.reasons.map((r) => r.kind)).toContain('demo_data');
  });

  it('no forecast covering arrival: never open, says data is missing', () => {
    const a = assess(ctx({ forecast: series({}, 10) }), at('08:00'), 240); // forecast ends 09:00
    expect(a.verdict_on_arrival).toBe('caution');
    expect(a.confidence).toBe('low');
    expect(a.reasons.find((r) => r.kind === 'no_forecast')!.severity).toBe('missing');
  });

  it('avalanche warning expiring before arrival lowers confidence', () => {
    const a = assess(ctx({}, { avalanche: { ...openDay.avalanche!, valid_until: at('10:00') } }), at('08:00'), 240);
    expect(a.reasons.map((r) => r.kind)).toContain('avalanche_expires');
    expect(a.confidence).toBe('medium');
  });

  it('avalanche level 4: closed', () => {
    const a = assess(ctx({}, { avalanche: { ...openDay.avalanche!, danger_level: 4, level: 'red' } }), at('08:00'), 240);
    expect(a.verdict_on_arrival).toBe('closed');
  });

  it('planning far ahead lowers confidence', () => {
    expect(assess(ctx(), at('08:00', 19), 120).confidence).toBe('medium'); // 26 h ahead
  });
});

describe('planDeparture: suggestions and timeline', () => {
  it('open trip: leave_before = before dark, minus drive time', () => {
    const p = planDeparture(ctx(), at('08:00'), 240);
    expect(p.leave_before!.slice(11, 13)).toBe('13'); // sunset ~17:19 - 4 h
    expect(p.wait_until).toBeNull();
    expect(p.summary).toMatch(/Leave before 1:\d\d PM to arrive before dark\.$/);
  });

  it('heavy snow in the afternoon: leave before it, minus drive time', () => {
    const p = planDeparture(ctx({ forecast: series({ 15: 2 }) }), at('08:00'), 240); // snow 14:00-15:00
    expect(p.leave_before).toBe(at('10:00'));
    expect(p.summary).toMatch(/arrive before heavy snow\.$/);
  });

  it('snow now: suggests waiting until snow + clearing time have passed, in daylight', () => {
    const p = planDeparture(ctx({ forecast: series({ 7: 2, 8: 2 }) }), at('07:00'), 120); // snow 06:00-08:00
    expect(p.verdict_on_arrival).toBe('closed');
    expect(p.wait_until).not.toBeNull();
    // snow stops 08:00 + 6 h clearing = 14:00; a 2 h drive arriving before ~17:19 -> start 12:00..15:19
    const w = Date.parse(p.wait_until!);
    expect(w).toBeGreaterThanOrEqual(Date.parse(at('12:00')));
    expect(w).toBeLessThanOrEqual(Date.parse(at('15:30')));
    expect(p.summary).toMatch(/Safer: wait and leave at/);
  });

  it('official closure: no wait_until, because reopening cannot be predicted', () => {
    const p = planDeparture(ctx({}, { roads: [{ name: 'Rohtang Pass', status: 'closed', reason: null }] }), at('08:00'), 240);
    expect(p.wait_until).toBeNull();
    expect(p.leave_before).toBeNull();
  });

  it('timeline: 48 half-hour slots over the next 24 hours, from the next half hour', () => {
    const p = planDeparture(ctx({ now: '2026-12-18T06:10:00+05:30' }), at('08:00'), 120);
    expect(p.timeline).toHaveLength(48);
    expect(p.timeline[0].start).toBe(at('06:30'));
    expect(p.timeline[47].start).toBe(at('06:00', 19));
    const mid = p.timeline.find((x) => x.start === at('10:00'))!;
    expect(mid.verdict).toBe('open');
    const night = p.timeline.find((x) => x.start === at('22:00'))!;
    expect(night.verdict).toBe('caution');
  });
});

describe('best start (final-day rules)', () => {
  const demoDay: Partial<DayPicture> = {
    roads: [{ name: 'Manali-Keylong', status: 'caution', reason: null }],
    roadsAreDemo: true,
    avalanche: { danger_level: 2, level: 'yellow', above_m: 3000, valid_until: '2026-12-18T17:30:00+05:30', issued_at: '2026-12-17T17:30:00+05:30' },
  };

  it('Lahaul-Spiti, 4 h drive: best is a daylight start that arrives before sunset', () => {
    const p = planDeparture(ctx({ now: '2026-12-18T02:00:00+05:30' }, demoDay), '2026-12-18T02:00:00+05:30', 240);
    const sun = sunTimes('2026-12-18', KEYLONG.lat, KEYLONG.lon)!;
    expect(p.best).not.toBeNull();
    expect(Date.parse(p.best!.start)).toBeGreaterThanOrEqual(Date.parse(sun.sunrise));
    expect(Date.parse(p.best!.arrive)).toBeLessThanOrEqual(Date.parse(sun.sunset));
    expect(p.best!.verdict).toBe('caution');
  });

  it('never picks a "can\'t tell" slot, and says none when nothing beats risky', () => {
    const p = planDeparture(ctx({ now: '2026-12-18T02:00:00+05:30' }, { ...demoDay, avalanche: null, avalancheCovered: false }), '2026-12-18T02:00:00+05:30', 240);
    expect(p.timeline.every((x) => x.verdict === 'unknown' || x.dark || x.verdict === 'caution')).toBe(true);
    expect(p.best === null || p.best.verdict !== 'unknown').toBe(true);
  });

  it('every slot carries its reasons, including darkness', () => {
    const p = planDeparture(ctx({ now: '2026-12-18T02:00:00+05:30' }, demoDay), '2026-12-18T02:00:00+05:30', 240);
    expect(p.timeline[0].reasons.some((r) => r.kind === 'dark')).toBe(true);
    expect(p.timeline[0].dark).toBe(true);
    expect(p.timeline[0].reasons.find((r) => r.kind === 'dark')!.text).toMatch(/Black ice/);
  });

  it('carries the bulletin over after valid_until instead of going blank', () => {
    const a = assess(ctx({ now: '2026-12-18T20:00:00+05:30' }, demoDay), '2026-12-19T09:00:00+05:30', 240);
    expect(a.verdict_on_arrival).not.toBe('unknown');
    expect(a.reasons.find((r) => r.kind === 'avalanche_expires')!.text).toMatch(/^Assuming the avalanche level issued 17 Dec holds/);
  });
});
