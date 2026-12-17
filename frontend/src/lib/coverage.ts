// Dead-zone warning data (feature 12).
// Only gaps that TRAI actually measured are shown. Districts without a TRAI
// highway drive test get an honest "no official measurement" answer, never a guess.
import data from '../../../data/coverage-gaps.json';

export type OperatorGap = { operator: string; pct: number };
export type RouteGap = { name: string; gaps: OperatorGap[]; worst: number };
export type DistrictCoverage =
  | { measured: true; source: string; url: string; note: string | null; routes: RouteGap[] }
  | { measured: false };

type RawTest = {
  district: string;
  source: string;
  url: string;
  note?: string;
  routes: { name: string; samples: Record<string, number[]> }[];
};

export const COVERAGE_CHECKED_ON = data.checked_on;

/** Poor-signal readings as a whole-number percent of all readings. */
export function gapPct(poor: number, total: number): number {
  if (!(total > 0) || poor < 0 || poor > total) throw new Error('bad sample counts');
  return Math.round((poor / total) * 100);
}

export function coverageFor(slug: string, tests: RawTest[] = data.tests as RawTest[]): DistrictCoverage {
  const t = tests.find((x) => x.district === slug);
  if (!t) return { measured: false };
  const routes = t.routes.map((r) => {
    const gaps = Object.entries(r.samples).map(([operator, [poor, total]]) => ({ operator, pct: gapPct(poor, total) }));
    return { name: r.name, gaps, worst: Math.max(...gaps.map((g) => g.pct)) };
  });
  return { measured: true, source: t.source, url: t.url, note: t.note ?? null, routes };
}
