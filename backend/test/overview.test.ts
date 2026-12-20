import { describe, expect, it } from 'vitest';
import { overviewOf } from '../src/lib/overview';

const st = (district: string, level: number | null, warn: string[] = [], issued = '2026-12-19T17:30:00+05:30') => ({
  slug: district.toLowerCase(), district, state: 'X', verdict: 'unknown', headline: 'Official road status unavailable', demo_data: true,
  avalanche: level === null ? null : { danger_level: level, level: ['', 'green', 'yellow', 'orange', 'red'][level], above_m: null, issued_at: issued, bulletin_id: 'AWB-1', url: 'https://example.org/b', source: 'DGRE' },
  weather_warnings: { items: warn.map((h, i) => ({ headline: h, sender: 'IMD', severity: 'Moderate', expires: `2026-12-2${i}T00:00:00Z`, url: 'https://example.org/w', event: 'Fog' })) },
});

describe('home bulletin overview', () => {
  it('lists every district and the elevated avalanche areas', () => {
    const o = overviewOf([st('Leh', 2), st('Shimla', 1), st('Gangtok', null)], '2026-12-20T00:00:00Z');
    expect(o.districts).toHaveLength(3);
    expect(o.elevated_avalanche).toEqual([{ name: 'Leh', level: 2, label: 'yellow' }]);
    expect(o.avalanche_bulletin?.issued_at).toBe('2026-12-19T17:30:00+05:30');
    expect(o.demo_roads).toBe(true);
  });
  it('says which districts the newest bulletin covers and which use an older one', () => {
    const lahaul = { ...st('Lahaul-Spiti', 2), avalanche: { ...st('Lahaul-Spiti', 2).avalanche!, assumed_from: '2026-12-19' } };
    const o = overviewOf([st('Leh', 3, [], '2026-12-20T17:30:00+05:30'), lahaul], '2026-12-20T18:00:00+05:30');
    expect(o.avalanche_bulletin?.issued_at).toBe('2026-12-20T17:30:00+05:30');
    expect(o.avalanche_bulletin?.covers).toEqual(['Leh']);
    expect(o.avalanche_bulletin?.older).toEqual([{ name: 'Lahaul-Spiti', issued_at: '2026-12-19T17:30:00+05:30', carried: true }]);
  });
  it('merges warnings across districts without repeats, soonest ending first', () => {
    const o = overviewOf([st('Leh', 1, ['Dense fog', 'Cold wave']), st('Shimla', 1, ['Dense fog'])], 'now');
    expect(o.warnings.map((w) => w.headline)).toEqual(['Dense fog', 'Cold wave']);
    expect(o.warnings[0].district).toBe('Leh');
  });
});
