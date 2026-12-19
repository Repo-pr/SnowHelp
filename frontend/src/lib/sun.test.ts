import { describe, expect, it } from 'vitest';
import { istToday, sunTimes } from './sun';

const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(11, 16);

describe('sunTimes', () => {
  it('gives Leh a winter sunrise near 7:30 and sunset near 17:20 IST', () => {
    const s = sunTimes('2026-12-20', 34.1526, 77.5771)!;
    const [rh, rm] = ist(s.sunrise).split(':').map(Number);
    const [sh, sm] = ist(s.sunset).split(':').map(Number);
    expect(Math.abs(rh * 60 + rm - (7 * 60 + 30))).toBeLessThan(15);
    expect(Math.abs(sh * 60 + sm - (17 * 60 + 18))).toBeLessThan(15);
  });
  it('reads the IST calendar day', () => {
    expect(istToday(new Date('2026-12-19T20:00:00Z'))).toBe('2026-12-20');
  });
});
