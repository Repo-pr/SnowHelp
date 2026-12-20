import { describe, expect, it } from 'vitest';
import { computeVerdict, type VerdictInput } from '../src/lib/verdict';

const open = (name: string) => ({ name, status: 'open' as const, reason: null });
const green = { danger_level: 1 as const, level: 'green' as const, above_m: null };
const noSnow = { snow_next_24h: false, snowfall_cm_24h: 0 };

/** A fully clean, fully covered, official input */
const clean: VerdictInput = {
  avalanche: green,
  avalancheCovered: true,
  roads: [open('NH-5')],
  roadsAreDemo: false,
  forecast: noSnow,
};
const v = (patch: Partial<VerdictInput>) => computeVerdict({ ...clean, ...patch });

describe('computeVerdict', () => {
  it('R8: open only when every source is present and clean', () => {
    const r = v({});
    expect(r.verdict).toBe('open');
    expect(r.headline).toBe('Roads reported open');
    expect(r.coverage).toEqual({ complete: true, note: 'All sources current.' });
  });

  it('R1: avalanche Red closes the district even if roads are open', () => {
    const r = v({ avalanche: { danger_level: 4, level: 'red', above_m: 3000 } });
    expect(r.verdict).toBe('closed');
    expect(r.headline).toBe('Avalanche danger Red above 3000 m: DGRE advises no movement');
  });

  it('R1: avalanche Black also closes', () => {
    expect(v({ avalanche: { danger_level: 5, level: 'black', above_m: null } }).verdict).toBe('closed');
  });

  it('R2: no road report and no avalanche reading or snow forecast means unknown, never open', () => {
    const r = v({ roads: null, avalanche: null, avalancheCovered: false, forecast: { snow_next_24h: false, snowfall_cm_24h: 0 } });
    expect(r.verdict).toBe('unknown');
    expect(r.headline).toBe('No official road report or avalanche bulletin: check with local police before you go');
    expect(r.coverage.complete).toBe(false);
    expect(r.coverage.note).toContain('No official road report');
  });

  it('R2: with no road report, an official avalanche reading gives caution, led by the level', () => {
    const r = v({ roads: null, avalanche: { danger_level: 3, level: 'orange', above_m: 2700, inferred: false } });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toBe('Avalanche danger Orange above 2700 m. No official road report: check with local police before you go');
    expect(v({ roads: null, avalanche: { danger_level: 1, level: 'green', above_m: null, inferred: true } }).headline).toMatch(/^No avalanche warning in force/);
  });

  it('R2: with no road report or avalanche reading, a snow forecast gives caution', () => {
    const r = v({ roads: null, avalanche: null, forecast: { snow_next_24h: true, snowfall_cm_24h: 12.4 } });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toMatch(/^Snow forecast, about 12 cm/);
  });

  it('R2c: live traffic data reporting a closure on the main road closes the district', () => {
    const r = v({ roads: null, avalanche: { danger_level: 3, level: 'orange', above_m: 2600 }, liveRoads: { closed: 'Srinagar to Sonamarg', checked: [] } });
    expect(r.verdict).toBe('closed');
    expect(r.headline).toBe('Road closure reported on Srinagar to Sonamarg (live traffic data). Avalanche danger Orange above 2600 m');
  });

  it('R2: live traffic data with no closure keeps caution and says it is not official', () => {
    const r = v({ roads: null, avalanche: { danger_level: 2, level: 'yellow', above_m: 3000 }, liveRoads: { closed: null, checked: ['Manali to Keylong'] } });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toContain('Live traffic data shows no closure on Manali to Keylong');
    expect(r.headline).toContain("isn't an official report");
  });

  it('R2: live data alone never makes a district open', () => {
    const r = v({ roads: null, avalanche: null, avalancheCovered: false, forecast: noSnow, liveRoads: { closed: null, checked: ['Gangtok to Tsomgo Lake'] } });
    expect(r.verdict).toBe('unknown');
    expect(r.headline).toContain('No avalanche bulletin');
  });

  it('R2: an empty road list is treated as no report', () => {
    expect(v({ roads: [], avalanche: null, forecast: null }).verdict).toBe('unknown');
  });

  it('R3: any closed road closes the verdict and is named', () => {
    const r = v({
      roads: [open('A'), { name: 'Rohtang Pass-Gramphu', status: 'closed', reason: 'snowfall' }, { name: 'Shinku La', status: 'closed', reason: null }],
    });
    expect(r.verdict).toBe('closed');
    expect(r.headline).toBe('Rohtang Pass-Gramphu and Shinku La closed');
  });

  it('R3: long lists are shortened', () => {
    const closed = ['A', 'B', 'C', 'D'].map((name) => ({ name, status: 'closed' as const, reason: null }));
    expect(v({ roads: closed }).headline).toBe('A, B and 2 more closed');
  });

  it('R4: a caution road gives caution with its reason', () => {
    const r = v({ roads: [open('A'), { name: 'Joshimath-Auli', status: 'caution', reason: 'snow and ice' }] });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toBe('Take care on Joshimath-Auli: snow and ice');
  });

  it('R5: avalanche Yellow with open roads gives caution', () => {
    const r = v({ avalanche: { danger_level: 2, level: 'yellow', above_m: 2900 } });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toBe('Roads open. Avalanche danger Yellow above 2900 m');
  });

  it('R6: snow in the forecast gives caution', () => {
    const r = v({ forecast: { snow_next_24h: true, snowfall_cm_24h: 7.6 } });
    expect(r.verdict).toBe('caution');
    expect(r.headline).toBe('Roads open, but snow is forecast (about 8 cm in 24 h)');
  });

  it('R7: missing avalanche bulletin blocks "open"', () => {
    const r = v({ avalanche: null });
    expect(r.verdict).toBe('caution');
    expect(r.coverage.note).toContain('No current DGRE avalanche bulletin');
  });

  it('R7: district outside DGRE coverage can still be open', () => {
    const r = v({ avalanche: null, avalancheCovered: false });
    expect(r.verdict).toBe('open');
    expect(r.coverage.complete).toBe(false);
    expect(r.coverage.note).toContain('do not cover this district');
  });

  it('R7: missing forecast blocks "open"', () => {
    const r = v({ forecast: null });
    expect(r.verdict).toBe('caution');
    expect(r.coverage.note).toContain('Weather forecast unavailable');
  });

  it('an inferred level 1 (no DGRE alert in force) allows open but is explained', () => {
    const r = v({ avalanche: { danger_level: 1, level: 'green', above_m: null, inferred: true } });
    expect(r.verdict).toBe('open');
    expect(r.coverage.note).toContain('No DGRE avalanche alert is in force');
  });

  it('demo road data never decides the verdict, is never "complete" and says so', () => {
    const r = v({ roadsAreDemo: true, avalanche: null, forecast: null });
    expect(r.verdict).toBe('unknown');
    // a demo road marked closed does not close it, and one marked open does not open it
    expect(v({ roadsAreDemo: true, avalanche: null, forecast: null, roads: [{ name: 'Zoji La', status: 'closed', reason: null }] }).verdict).toBe('unknown');
    expect(v({ roadsAreDemo: true, roads: [{ name: 'Zoji La', status: 'open', reason: null }] }).verdict).not.toBe('open');
    const av = v({ roadsAreDemo: true, avalanche: { danger_level: 3, level: 'orange', above_m: 3000, inferred: false } });
    expect(av.verdict).toBe('caution');
    expect(av.headline).toContain('Avalanche danger Orange');
    expect(v({ roadsAreDemo: true, avalanche: { danger_level: 4, level: 'red', above_m: null, inferred: false } }).verdict).toBe('closed');
    expect(r.coverage.complete).toBe(false);
    expect(r.coverage.note).toContain('No official road report exists for this district');
  });

  it('closed beats caution beats open', () => {
    const r = v({
      roads: [{ name: 'A', status: 'caution', reason: null }, { name: 'B', status: 'closed', reason: null }],
      forecast: { snow_next_24h: true, snowfall_cm_24h: 20 },
    });
    expect(r.verdict).toBe('closed');
  });
});
