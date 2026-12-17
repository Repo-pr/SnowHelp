import WORDS from './spotwords.json';

/**
 * SnowHelp spot words: our own reversible, offline encoding of a position as
 * three words, e.g. "lantern.oyster.pavilion". Not what3words and not
 * compatible with it.
 *
 * How it works
 *  - Area covered: latitude 6°N to 38°N, longitude 66°E to 98°E (all of India,
 *    including J&K, Ladakh and Sikkim, plus Nepal, Bhutan and neighbouring areas).
 *  - That square is cut into a 685,000 x 685,000 grid. Each cell is
 *    32/685,000 of a degree: about 5.2 m north-south and 4.4 to 5.2 m east-west.
 *  - The cell number is shuffled by a fixed reversible formula (multiply by an
 *    odd constant modulo 7776^3) so neighbouring cells get unrelated words.
 *  - The result is written in base 7776 using the EFF large word list
 *    (7,776 words, CC BY 3.0 US, Electronic Frontier Foundation).
 *  - Decoding gives the centre of the cell, at most about 3.6 m from the
 *    original point. The phone's GPS error (often 5 to 50 m) is usually larger.
 *
 * Honest limits
 *  - Almost any three words from the list decode to SOME place inside the area,
 *    so a wrong word sends rescuers to a wrong place far away without any error.
 *    Always send the coordinates too; spot words are a backup that is easy to
 *    say over a bad phone line.
 *  - Outside the area there are no spot words (encode returns null).
 */

const W = WORDS as string[];
const INDEX = new Map(W.map((w, i) => [w, i]));
const B = BigInt(W.length); // 7776
const M = B * B * B; // 470,184,984,576
const N = 685_000n; // cells per side
const LAT0 = 6;
const LON0 = 66;
const SPAN = 32;
const CELL = SPAN / Number(N); // degrees
const K = 2_654_435_761n; // odd and not divisible by 3, so invertible modulo 7776^3 = 2^15 * 3^15
const C = 123_456_789_012n;
const K_INV = modInverse(K, M);

export const SPOT_AREA = { south: LAT0, north: LAT0 + SPAN, west: LON0, east: LON0 + SPAN };
export const CELL_METRES = { northSouth: CELL * 111_320, eastWestAt32N: CELL * 111_320 * Math.cos((32 * Math.PI) / 180) };

function mod(a: bigint, m: bigint) {
  const r = a % m;
  return r < 0n ? r + m : r;
}

function modInverse(a: bigint, m: bigint): bigint {
  let [oldR, r] = [a, m];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) throw new Error('not invertible');
  return mod(oldS, m);
}

export function inArea(lat: number, lon: number) {
  return lat >= LAT0 && lat < LAT0 + SPAN && lon >= LON0 && lon < LON0 + SPAN;
}

/** Position -> "word.word.word", or null outside the covered area */
export function encodeSpot(lat: number, lon: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inArea(lat, lon)) return null;
  const i = BigInt(Math.min(Number(N) - 1, Math.floor((lat - LAT0) / CELL)));
  const j = BigInt(Math.min(Number(N) - 1, Math.floor((lon - LON0) / CELL)));
  const y = mod((i * N + j) * K + C, M);
  return [y / (B * B), (y / B) % B, y % B].map((d) => W[Number(d)]).join('.');
}

export type Decoded = { ok: true; lat: number; lon: number } | { ok: false; error: string };

/** "word.word.word" (dots, spaces or slashes; any case) -> centre of the cell */
export function decodeSpot(text: string): Decoded {
  const parts = text.trim().toLowerCase().split(/[\s./,]+/).filter(Boolean);
  if (parts.length !== 3) return { ok: false, error: 'Enter exactly three words.' };
  const idx = parts.map((p) => INDEX.get(p));
  const bad = parts.filter((_, n) => idx[n] === undefined);
  if (bad.length) return { ok: false, error: `Not in the SnowHelp word list: ${bad.join(', ')}` };
  const y = (BigInt(idx[0]!) * B + BigInt(idx[1]!)) * B + BigInt(idx[2]!);
  const x = mod((y - C) * K_INV, M);
  if (x >= N * N) return { ok: false, error: 'These words are not a SnowHelp spot.' };
  const i = Number(x / N);
  const j = Number(x % N);
  return {
    ok: true,
    lat: Math.round((LAT0 + (i + 0.5) * CELL) * 1e6) / 1e6,
    lon: Math.round((LON0 + (j + 0.5) * CELL) * 1e6) / 1e6,
  };
}
