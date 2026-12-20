import { GUIDE } from '../../../frontend/src/lib/survival';
import type { Verdict } from '../sources/types';

/**
 * The only texts SnowHelp will read aloud: a survival guide topic (the same words the app
 * shows, in English or Hindi) or a district's current verdict. No free text, so the voice
 * endpoint can't be used to say anything else.
 */

export type SpeechLang = 'en' | 'hi';

const VERDICT_EN: Record<Verdict, string> = { open: 'Go', caution: 'Be careful', closed: 'Danger', unknown: 'Check locally' };
/** Same words the app shows: caution is worded by the official avalanche level */
const CAUTION_EN: Record<number, string> = { 1: 'Low risk', 2: 'Be careful', 3: 'High risk' };
const CAUTION_HI: Record<number, string> = { 1: 'कम जोखिम। सावधानी से चलें।', 2: 'सावधान रहें। रास्ते पर जोखिम है।', 3: 'ज़्यादा जोखिम। ज़रूरी न हो तो यात्रा न करें।' };
const VERDICT_HI: Record<Verdict, string> = {
  open: 'रास्ता खुला है।',
  caution: 'सावधानी। रास्ते पर जोखिम है।',
  closed: 'खतरा। यात्रा न करें।',
  unknown: 'पक्की जानकारी नहीं है।',
};

export const GUIDE_IDS = GUIDE.map((t) => t.id);

/** Plain text of one guide topic, or null for an unknown id */
export function guideText(id: string, lang: SpeechLang): string | null {
  const t = GUIDE.find((g) => g.id === id);
  if (!t) return null;
  const hi = lang === 'hi';
  const parts = [hi ? t.titleHi : t.title, hi ? t.gistHi : t.gist];
  for (const b of t.blocks) {
    parts.push(hi ? b.headingHi : b.heading);
    for (const l of b.lines) parts.push(hi ? l.hi : l.text);
  }
  parts.push(hi ? 'आपातकाल में 112 पर कॉल करें।' : 'In an emergency, call 112.');
  return clean(parts.join(hi ? '। ' : '. '));
}

/** Spoken verdict for a district. The Hindi version is a fixed sentence per verdict (the headline is English only). */
export function verdictText(district: string, verdict: Verdict, headline: string, demo: boolean, lang: SpeechLang, level: number | null = null): string {
  const cau = verdict === 'caution' ? (level ?? 1) : null;
  if (lang === 'hi') {
    return clean(`${district}. ${cau ? CAUTION_HI[cau] ?? VERDICT_HI.caution : VERDICT_HI[verdict]} ${demo ? 'सड़क की जानकारी डेमो डेटा है।' : ''} आपातकाल में 112 पर कॉल करें।`);
  }
  return clean(`${district}. ${cau ? CAUTION_EN[cau] ?? VERDICT_EN.caution : VERDICT_EN[verdict]}. ${headline}. ${demo ? 'There is no official road report: ask the local police before you go. ' : ''}In an emergency, call 112.`);
}

/** Collapse whitespace and doubled stops; Polly allows 3000 characters, we stay well under */
function clean(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/\.\s*\./g, '.').replace(/।\s*।/g, '।').trim().slice(0, 2800);
}
