import { describe, expect, it } from 'vitest';
import { bandFor, coldRisk, windChillC } from './windchill';

describe('wind chill (NWS 2001 formula)', () => {
  it('matches the published NWS chart', () => {
    // NWS chart: 0 °F with 15 mph wind -> -19 °F; 20 °F with 10 mph -> 9 °F
    const f = (c: number) => (c * 9) / 5 + 32;
    expect(Math.round(f(windChillC(-17.7778, 15 * 1.609344)))).toBe(-19);
    expect(Math.round(f(windChillC(-6.6667, 10 * 1.609344)))).toBe(9);
  });

  it('matches the Environment Canada metric chart', () => {
    // -20 °C with 30 km/h wind -> about -33
    expect(Math.round(windChillC(-20, 30))).toBe(-33);
    expect(Math.round(windChillC(-10, 20))).toBe(-18);
  });

  it('equals the air temperature in near-calm air', () => {
    expect(windChillC(-8, 3)).toBe(-8);
  });
});

describe('cold risk bands (Environment Canada)', () => {
  it('puts wind chill into the right band', () => {
    expect(bandFor(-5).level).toBe('low');
    expect(bandFor(-10).level).toBe('moderate');
    expect(bandFor(-27.4).level).toBe('moderate');
    expect(bandFor(-28).level).toBe('high');
    expect(bandFor(-40).level).toBe('very_high');
    expect(bandFor(-50).level).toBe('severe');
    expect(bandFor(-60).level).toBe('extreme');
  });

  it('gives a frostbite time and flags exposure that reaches it', () => {
    const r = coldRisk({ tempC: -20, windKmh: 30, wet: false, exposureMin: 15 });
    expect(r.ok && r.level).toBe('high');
    expect(r.ok && r.frostbiteWithinMin).toBe(10);
    expect(r.ok && r.frostbiteLikely).toBe(true);
    const short = coldRisk({ tempC: -20, windKmh: 30, wet: false, exposureMin: 5 });
    expect(short.ok && short.frostbiteLikely).toBe(false);
  });

  it('raises the risk one level when wet or in very strong wind', () => {
    const r = coldRisk({ tempC: -20, windKmh: 30, wet: true, exposureMin: 5 });
    expect(r.ok && r.band.level).toBe('high');
    expect(r.ok && r.level).toBe('very_high');
    expect(r.ok && r.frostbiteWithinMin).toBe(5);
    const both = coldRisk({ tempC: -60, windKmh: 60, wet: true, exposureMin: 1 });
    expect(both.ok && both.level).toBe('extreme'); // never above the top band
  });

  it('rejects bad input and warm air', () => {
    expect(coldRisk({ tempC: 15, windKmh: 10, wet: false, exposureMin: 10 }).ok).toBe(false);
    expect(coldRisk({ tempC: Number.NaN, windKmh: 10, wet: false, exposureMin: 10 }).ok).toBe(false);
    expect(coldRisk({ tempC: -5, windKmh: -1, wet: false, exposureMin: 10 }).ok).toBe(false);
  });
});
