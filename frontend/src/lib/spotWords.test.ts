import { describe, expect, it } from 'vitest';
import WORDS from './spotwords.json';
import { CELL_METRES, decodeSpot, encodeSpot } from './spotWords';

/** distance in metres (equirectangular, fine at these scales) */
function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const k = 111_320;
  const dy = (a.lat - b.lat) * k;
  const dx = (a.lon - b.lon) * k * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

// Deterministic pseudo-random points (no Math.random, so failures are reproducible)
function* points(n: number) {
  let s = 42;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let k = 0; k < n; k++) yield { lat: 6 + rnd() * 32, lon: 66 + rnd() * 32 };
}

describe('spot words', () => {
  it('word list: 7776 unique words', () => {
    expect(WORDS).toHaveLength(7776);
    expect(new Set(WORDS).size).toBe(7776);
  });

  it('round trip: 20,000 points across the area decode within 3.7 m', () => {
    let worst = 0;
    for (const p of points(20_000)) {
      const words = encodeSpot(p.lat, p.lon)!;
      expect(words.split('.')).toHaveLength(3);
      const d = decodeSpot(words);
      if (!d.ok) throw new Error(`${words}: ${d.error}`);
      worst = Math.max(worst, metres(p, d));
    }
    expect(worst).toBeLessThan(3.7);
  });

  it('real places, including the corners of the area', () => {
    for (const p of [
      { lat: 32.2432, lon: 77.1892 }, // Manali
      { lat: 34.1526, lon: 77.5771 }, // Leh
      { lat: 27.3314, lon: 88.6138 }, // Gangtok
      { lat: 6, lon: 66 },
      { lat: 37.999999, lon: 97.999999 },
    ]) {
      const d = decodeSpot(encodeSpot(p.lat, p.lon)!);
      expect(d.ok && metres(p, d)).toBeLessThan(3.7);
    }
  });

  it('is deterministic, and neighbouring cells get unrelated words', () => {
    expect(encodeSpot(32.2432, 77.1892)).toBe(encodeSpot(32.2432, 77.1892));
    const a = encodeSpot(32.2432, 77.1892)!.split('.');
    const b = encodeSpot(32.2432, 77.1892 + 6e-5)!.split('.'); // next cell east
    expect(a).not.toEqual(b);
  });

  it('decoding the centre gives the same words (stable)', () => {
    for (const p of points(2000)) {
      const w = encodeSpot(p.lat, p.lon)!;
      const d = decodeSpot(w);
      expect(d.ok && encodeSpot(d.lat, d.lon)).toBe(w);
    }
  });

  it('outside the area: no words', () => {
    expect(encodeSpot(51.5, -0.12)).toBeNull(); // London
    expect(encodeSpot(5.9, 77)).toBeNull();
    expect(encodeSpot(38, 77)).toBeNull();
    expect(encodeSpot(NaN, 77)).toBeNull();
  });

  it('accepts spaces, slashes and capitals; rejects wrong input clearly', () => {
    const w = encodeSpot(32.2432, 77.1892)!;
    const spaced = w.split('.').join(' ').toUpperCase();
    expect(decodeSpot(spaced)).toEqual(decodeSpot(w));
    expect(decodeSpot('one.two')).toMatchObject({ ok: false, error: /three words/ });
    expect(decodeSpot('abacus.zoom.qwertyz')).toMatchObject({ ok: false, error: /qwertyz/ });
  });

  it('documented cell size is about 5 m', () => {
    expect(CELL_METRES.northSouth).toBeGreaterThan(5.1);
    expect(CELL_METRES.northSouth).toBeLessThan(5.3);
    expect(CELL_METRES.eastWestAt32N).toBeGreaterThan(4.3);
    expect(CELL_METRES.eastWestAt32N).toBeLessThan(4.5);
  });
});
