/**
 * Live smoke test, no AWS needed: fetches the real sources through the same
 * adapters the ingest Lambda uses, then builds every district's /api/status
 * response in memory.  Run:  npm run smoke
 */
import { DISTRICTS } from '../src/lib/districts';
import { buildStatus } from '../src/lib/status';
import { addDays, todayIst } from '../src/lib/time';
import { DgreBulletinSource } from '../src/sources/dgreBulletin';
import { OpenMeteoSource } from '../src/sources/openMeteo';
import { DemoRoadReportSource } from '../src/sources/roadReports';
import { DANGER_COLORS, type AvalancheReading } from '../src/sources/types';

const today = todayIst();
const dgre = new DgreBulletinSource();
const bulletins = (await Promise.all([today, addDays(today, -1)].map((d) => dgre.fetchBulletin(d)))).filter(
  (b) => b !== null,
);
console.log(`DGRE bulletins found: ${bulletins.map((b) => b.bulletin_id).join(', ') || 'none'}`);

const roads = await new DemoRoadReportSource().fetchReports(today);
const weather = new OpenMeteoSource();

for (const d of DISTRICTS) {
  const avalanche: AvalancheReading[] = bulletins.flatMap((b) => {
    const row = d.dgre_name ? b.levels[d.dgre_name.toLowerCase()] : undefined;
    return row
      ? [{ level: DANGER_COLORS[row.level], danger_level: row.level, above_m: row.above_m, source: b.source,
           bulletin_id: b.bulletin_id, issued_at: b.issued_at, valid_until: b.valid_until, url: b.url }]
      : [];
  });
  const s = buildStatus(d, today, {
    avalanche,
    roads: roads.filter((r) => r.district === d.slug),
    forecast: await weather.fetchForecast(d),
  });
  console.log(
    `${s.verdict.toUpperCase().padEnd(8)} ${d.slug.padEnd(13)} ${s.headline}\n` +
      `         avalanche=${s.avalanche?.level ?? '-'}  snow24h=${s.forecast?.snowfall_cm_24h ?? '-'}cm  ` +
      `tmin=${s.forecast?.temp_min_c ?? '-'}C  | ${s.coverage.note}`,
  );
}
