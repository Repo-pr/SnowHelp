import type { AvalancheReading, ForecastSummary, RoadEntry, Verdict } from '../sources/types';

/**
 * The verdict engine. A pure function: same input, same output, no I/O.
 * Rules are documented for humans in docs/VERDICT_RULES.md. Keep both in sync.
 *
 * Principle: unknown beats guessing. "open" is only given when every source
 * is present and clean.
 *
 * Demo road data never decides the verdict (R2): a hand-entered scenario must not
 * turn into a real-world "open", "caution" or "closed". It is still shown, labelled,
 * under the verdict. With no official road report, the official avalanche level (or a
 * snow forecast) gives "caution"; with neither, the verdict is "unknown".
 */

export interface VerdictInput {
  /** null = no current bulletin */
  avalanche: Pick<AvalancheReading, 'danger_level' | 'level' | 'above_m' | 'inferred' | 'assumed_from'> | null;
  /** true if DGRE normally covers this district */
  avalancheCovered: boolean;
  /** null = no current road report */
  roads: Pick<RoadEntry, 'name' | 'status' | 'reason'>[] | null;
  roadsAreDemo: boolean;
  /** null = forecast unavailable */
  forecast: Pick<ForecastSummary, 'snow_next_24h' | 'snowfall_cm_24h'> | null;
  /**
   * Live road incidents (Amazon Location / HERE traffic data, not an official report), today only.
   * closed = a main road with a reported closure; checked = main roads with no closure reported.
   */
  liveRoads?: { closed: string | null; checked: string[] } | null;
}

export interface VerdictResult {
  verdict: Verdict;
  headline: string;
  coverage: { complete: boolean; note: string };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

function avalanchePhrase(a: NonNullable<VerdictInput['avalanche']>): string {
  const where = a.above_m ? ` above ${a.above_m} m` : '';
  return `Avalanche danger ${cap(a.level)}${where}${assumedNote(a)}`;
}

/** " (assuming the level issued 20 Dec holds)" when the bulletin is carried over */
function assumedNote(a: NonNullable<VerdictInput['avalanche']>): string {
  if (!a.assumed_from) return '';
  const [y, m, d] = a.assumed_from.split('-').map(Number);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
  return y ? ` (assuming the level issued ${d} ${mon} holds)` : '';
}

function coverageFor(input: VerdictInput): VerdictResult['coverage'] {
  const notes: string[] = [];
  if (input.roads === null) notes.push('No official road report for this district today.');
  else if (input.roadsAreDemo) notes.push('No official road report exists for this district. Live traffic data is not an official report: ask the local police before you go.');
  if (input.avalanche === null) {
    notes.push(
      input.avalancheCovered
        ? 'No current DGRE avalanche bulletin available.'
        : 'DGRE avalanche bulletins do not cover this district.',
    );
  }
  if (input.avalanche?.inferred) {
    notes.push('No DGRE avalanche alert is in force for this district, so it is shown as level 1 (lowest danger).');
  }
  if (input.forecast === null) notes.push('Weather forecast unavailable.');

  const complete =
    input.roads !== null && !input.roadsAreDemo && input.avalanche !== null && input.forecast !== null;
  return { complete, note: notes.length ? notes.join(' ') : 'All sources current.' };
}

export function computeVerdict(input: VerdictInput): VerdictResult {
  const coverage = coverageFor(input);
  const out = (verdict: Verdict, headline: string): VerdictResult => ({ verdict, headline, coverage });
  const av = input.avalanche;

  // R1: DGRE Red/Black means "suspend all movement" -> closed, whatever the roads say
  if (av && av.danger_level >= 4) {
    return out('closed', `${avalanchePhrase(av)}: DGRE advises no movement`);
  }

  // R2: no official road report (none, or only a labelled demo scenario). Never assume a road is open.
  //   With an official avalanche reading, the verdict is caution: a real warning is in force and the
  //   roads are unverified. Without one, it stays unknown. Demo roads never decide it either way.
  if (input.roads === null || input.roads.length === 0 || input.roadsAreDemo) {
    const live = input.liveRoads;
    // R2c: live traffic data reports a closure on the district's main road -> closed
    if (live?.closed) {
      const lead = av && !av.inferred && av.danger_level >= 2 ? `. ${avalanchePhrase(av)}` : '';
      return out('closed', `Road closure reported on ${live.closed} (live traffic data)${lead}`);
    }
    const roadsLine = live?.checked.length
      ? `Live traffic data shows no closure on ${listNames(live.checked)}, but it isn't an official report: check with local police before you go`
      : 'No official road report: check with local police before you go';
    if (av) {
      const lead = av.inferred ? `No avalanche warning in force (level 1)${assumedNote(av)}` : avalanchePhrase(av);
      return out('caution', `${lead}. ${roadsLine}`);
    }
    if (input.forecast?.snow_next_24h) {
      return out('caution', `Snow forecast, about ${Math.round(input.forecast.snowfall_cm_24h)} cm in 24 h. ${roadsLine}`);
    }
    return out('unknown', live?.checked.length
      ? `No avalanche bulletin. ${roadsLine}`
      : `No official road report or avalanche bulletin: check with local police before you go`);
  }

  // R3: any road closed -> closed
  const closed = input.roads.filter((r) => r.status === 'closed');
  if (closed.length) {
    return out('closed', `${listNames(closed.map((r) => r.name))} closed`);
  }

  // R4: any road flagged caution -> caution
  const careful = input.roads.filter((r) => r.status === 'caution');
  if (careful.length) {
    const first = careful[0];
    const why = careful.length === 1 && first.reason ? `: ${first.reason}` : '';
    return out('caution', `Take care on ${listNames(careful.map((r) => r.name))}${why}`);
  }

  // R5: avalanche Yellow/Orange -> caution
  if (av && av.danger_level >= 2) {
    return out('caution', `Roads open. ${avalanchePhrase(av)}`);
  }

  // R6: snow forecast in the next 24 hours -> caution
  if (input.forecast?.snow_next_24h) {
    const cm = Math.round(input.forecast.snowfall_cm_24h);
    return out('caution', `Roads open, but snow is forecast (about ${cm} cm in 24 h)`);
  }

  // R7: a safety source is missing -> we can't say "open" with confidence
  if (av === null && input.avalancheCovered) {
    return out('caution', 'Roads reported open, but no current avalanche bulletin');
  }
  if (input.forecast === null) {
    return out('caution', 'Roads reported open, but the weather forecast is unavailable');
  }

  // R8: everything present and clean
  return out('open', 'Roads reported open');
}
