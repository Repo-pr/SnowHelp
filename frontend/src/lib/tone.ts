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
  if (verdict === 'closed' && (level == null || level < 4)) return 'Road closure reported';
  if (level == null) return verdict === 'caution' ? 'Snow forecast' : null;
  return ['', 'Low avalanche danger (level 1)', 'Yellow avalanche alert (level 2)', 'Orange avalanche alert (level 3)', 'Red avalanche alert (level 4)', 'Black avalanche alert (level 5)'][level] ?? null;
}

/** The word on the verdict box. Plain words that match the colour, so a glance is enough. */
export const TONE_WORD: Record<Tone, string> = {
  open: 'GO',
  mild: 'LOW RISK',
  caution: 'BE CAREFUL',
  orange: 'HIGH RISK',
  closed: 'DANGER',
  unknown: 'CHECK LOCALLY',
};

/** Short form for chips and lists */
export const TONE_SHORT: Record<Tone, string> = {
  open: 'Go',
  mild: 'Low risk',
  caution: 'Be careful',
  orange: 'High risk',
  closed: 'Danger',
  unknown: 'Check locally',
};

/** What to do, matched to the colour */
export const TONE_ADVICE: Record<Tone, string> = {
  open: 'Roads are reported open. Mountain weather changes fast, so check again just before you leave.',
  mild: 'No major warning in force. Carry snow chains, warm clothes, food, water and a full tank, and ask the local police about the road before you go.',
  caution: 'Travel only if you need to. Carry snow chains, warm clothes, food, water and a full tank. Start early, tell someone your route, and ask the local police about the road before you go.',
  orange: 'Avoid this trip unless it is essential. Avalanches are likely on steep slopes: don’t stop under snow-loaded slopes, travel in daylight only, and check with the local police first.',
  closed: 'Do not travel. Wait for the warning to end or the road to reopen, and never try to drive past a closure.',
  unknown: 'We have no current official report. Do not assume the road is open. Ask the local police or district control room before you leave.',
};
