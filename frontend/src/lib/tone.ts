import type { Verdict } from '../types';

/**
 * Colour for a verdict box. The verdict word stays honest (Caution, Closed,
 * Check locally); the colour shows how serious the official danger is, so
 * an Orange avalanche alert doesn't look the same as a quiet day.
 */
export type Tone = 'open' | 'mild' | 'caution' | 'orange' | 'closed' | 'unknown';

export function verdictTone(verdict: Verdict, level: number | null | undefined): Tone {
  if (verdict === 'closed') return 'closed';
  if (verdict === 'open') return 'open';
  if (verdict === 'unknown') return 'unknown';
  if (level != null && level >= 4) return 'closed';
  if (level === 3) return 'orange';
  if (level === 2) return 'caution';
  return 'mild';
}

/** Short line under the verdict word saying which official alert set the colour. */
export function toneNote(verdict: Verdict, level: number | null | undefined): string | null {
  if (verdict !== 'caution' && verdict !== 'closed') return null;
  if (level == null) return verdict === 'caution' ? 'Snow forecast' : null;
  return ['', 'Low avalanche danger (level 1)', 'Yellow avalanche alert (level 2)', 'Orange avalanche alert (level 3)', 'Red avalanche alert (level 4)', 'Black avalanche alert (level 5)'][level] ?? null;
}
