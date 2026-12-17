/**
 * Feature 13: avalanche "golden hour" countdown. EDUCATIONAL ONLY.
 *
 * Survival phases from Haegeli, Falk, Brugger, Etter & Boyd, "Comparison of avalanche
 * survival patterns in Canada and Switzerland", CMAJ 2011;183(7):789-795
 * (https://pmc.ncbi.nlm.nih.gov/articles/PMC3080528):
 *   - Swiss data: survival stays above 91% for the first 18 minutes of complete burial,
 *     then drops steeply to about 34% by 35 minutes (asphyxia), then levels off.
 *   - Canadian data drops sooner, so the authors suggest about 10 minutes as the more
 *     realistic target for digging people out.
 * Rescue steps: Sierra Avalanche Center, "Companion rescue"
 * (https://www.sierraavalanchecenter.org/blog/companion-rescue) and the Swiss KAT
 * "Avalanche accident" card (https://www.slf.ch/fileadmin/user_upload/SLF/Lawinen/Lawinenkunde_und_Praevention/KAT/2026_KAT_Merkblatt_Lawinenunfall_EN.pdf).
 */

export const AVALANCHE_SOURCES = {
  curve: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3080528',
  sac: 'https://www.sierraavalanchecenter.org/blog/companion-rescue',
  kat: 'https://www.slf.ch/fileadmin/user_upload/SLF/Lawinen/Lawinenkunde_und_Praevention/KAT/2026_KAT_Merkblatt_Lawinenunfall_EN.pdf',
};

export type BurialPhase = 'target' | 'survival' | 'asphyxia' | 'latent';

export interface PhaseInfo {
  phase: BurialPhase;
  title: string;
  text: string;
  /** minute this phase ends, or null for the last phase */
  endsAt: number | null;
}

export const PHASES: PhaseInfo[] = [
  { phase: 'target', endsAt: 10, title: 'Dig them out now',
    text: 'Researchers suggest aiming to free a buried person within about 10 minutes.' },
  { phase: 'survival', endsAt: 18, title: 'Every minute counts',
    text: 'In Swiss records, more than 9 in 10 people dug out within 18 minutes survived.' },
  { phase: 'asphyxia', endsAt: 35, title: 'Keep digging',
    text: 'Between 18 and 35 minutes, survival falls steeply, to about 1 in 3, mostly from lack of air.' },
  { phase: 'latent', endsAt: null, title: 'Do not give up',
    text: 'After 35 minutes the chances fall more slowly. Some people with an air pocket survive much longer.' },
];

export function phaseAt(minutes: number): PhaseInfo {
  if (!Number.isFinite(minutes) || minutes < 0) return PHASES[0];
  return PHASES.find((p) => p.endsAt !== null && minutes < p.endsAt) ?? PHASES[PHASES.length - 1];
}

/** "mm:ss", counting up; hours shown once past 60 minutes */
export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Companion rescue, for people on a road with no special gear. Each step cites where it comes from. */
export const RESCUE_STEPS: { text: string; src: 'sac' | 'kat' }[] = [
  { text: 'Watch the person while the snow moves. Note the last place you saw them.', src: 'sac' },
  { text: 'Call for help: 112, or have someone do it while you search.', src: 'kat' },
  { text: 'Check it is safe: look for snow above that could still come down.', src: 'sac' },
  { text: 'Go to the last place you saw them and search downhill from it for clues: a glove, a hand, a bag.', src: 'sac' },
  { text: 'If your group has avalanche transceivers, switch them all to search and follow them.', src: 'sac' },
  { text: 'When you find the spot, probe (a pole or stick) to locate them, then dig.', src: 'kat' },
  { text: 'Give first aid. Keep them warm and call 112 again.', src: 'kat' },
];
