/**
 * Check: does SACHET (what AWS can reach) agree with the DGRE PDF (what only
 * India can reach)? Prints both for every district.
 *   npm run compare:sachet [-- 2026-12-17T18:00:00+05:30]
 */
import { DISTRICTS } from '../src/lib/districts';
import { todayIst, nowIst } from '../src/lib/time';
import { DgreBulletinSource } from '../src/sources/dgreBulletin';
import { fetchSachetAlerts, readingsFromAlerts } from '../src/sources/sachetAvalanche';
import { pickAvalanche } from '../src/lib/select';

const at = process.argv[2] ?? nowIst();
const pdf = await new DgreBulletinSource().fetchBulletin(todayIst(new Date(at)));
const recs = readingsFromAlerts(await fetchSachetAlerts(), DISTRICTS, at);

console.log(`at ${at}   PDF bulletin: ${pdf?.bulletin_id ?? 'not available'}`);
let mismatches = 0;
for (const d of DISTRICTS) {
  const s = pickAvalanche(recs.filter((r) => r.slug === d.slug).map((r) => r.reading), at);
  const p = pdf?.levels[d.dgre_name!.toLowerCase()];
  const sTxt = s ? `L${s.danger_level}${s.above_m ? `>${s.above_m}m` : ''}${s.inferred ? ' (no alert)' : ''}` : 'unknown';
  const pTxt = p ? `L${p.level}${p.above_m ? `>${p.above_m}m` : ''}` : '-';
  const bad = s && p && s.danger_level < p.level; // SACHET says SAFER than DGRE: never acceptable
  if (bad) mismatches++;
  console.log(`${d.slug.padEnd(13)} SACHET ${sTxt.padEnd(20)} PDF ${pTxt.padEnd(12)} ${bad ? 'UNSAFE MISMATCH' : 'ok'}`);
}
process.exit(mismatches ? 1 : 0);
