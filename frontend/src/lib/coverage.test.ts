import { describe, expect, it } from 'vitest';
import data from '../../../data/coverage-gaps.json';
import { coverageFor, gapPct } from './coverage';

describe('coverage gaps', () => {
  it('works out percentages from TRAI sample counts', () => {
    expect(gapPct(4040, 11146)).toBe(36);
    expect(gapPct(5105, 9930)).toBe(51);
    expect(() => gapPct(5, 0)).toThrow();
    expect(() => gapPct(10, 5)).toThrow();
  });

  it('gives Leh the measured Ladakh routes, with the worst operator per route', () => {
    const c = coverageFor('leh');
    expect(c.measured).toBe(true);
    if (!c.measured) return;
    expect(c.routes).toHaveLength(3);
    expect(c.routes[1].worst).toBe(51); // Nubra to Pangong, Jio
    expect(c.url).toMatch(/^https:\/\/pib\.gov\.in\//);
  });

  it('never guesses for a district TRAI did not test', () => {
    expect(coverageFor('ganderbal')).toEqual({ measured: false });
    expect(coverageFor('shimla')).toEqual({ measured: false });
  });

  it('only holds official TRAI figures, with a source for each', () => {
    expect(data.demo_data).toBe(false);
    for (const t of data.tests) {
      expect(t.url).toMatch(/^https:\/\/(www\.)?pib\.gov\.in\//);
      expect(t.source).toMatch(/TRAI/);
    }
  });
});
