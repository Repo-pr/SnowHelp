import type { District } from '../sources/types';
import type { DistrictRecords } from './store';
import { pickAvalanche, pickRoads, summariseForecast } from './select';
import { computeVerdict } from './verdict';
import { stormWarning } from './pressure';
import { nowIst, referenceTime } from './time';

/**
 * Pure: stored records + request -> the /api/status response body.
 * Kept separate from the Lambda handler so it can be unit-tested without AWS.
 */
export function buildStatus(district: District, date: string, records: DistrictRecords, now: Date = new Date()) {
  const nowIso = nowIst(now);
  const ref = referenceTime(date, now);

  const avalanche = pickAvalanche(records.avalanche, ref);
  const roadReport = pickRoads(records.roads, date, ref);
  const forecast = summariseForecast(records.forecast, ref, nowIso);

  // Live road incidents count only for today and only while fresh (refreshed hourly)
  const inc = records.incidents;
  const liveFresh = inc && date === nowIso.slice(0, 10) && now.getTime() - Date.parse(inc.fetched_at) < 3 * 3600_000 ? inc : null;
  const liveRoads = liveFresh
    ? {
        closed: liveFresh.routes.find((r) => r.incidents.some((i) => i.type === 'RoadClosure'))?.name ?? null,
        checked: liveFresh.routes.filter((r) => r.found).map((r) => r.name),
      }
    : null;

  const result = computeVerdict({
    avalanche,
    avalancheCovered: district.dgre_name !== null,
    roads: roadReport?.roads ?? null,
    roadsAreDemo: roadReport?.demo_data ?? false,
    forecast,
    liveRoads,
  });

  return {
    district: district.name,
    state: district.state,
    date,
    as_of: nowIso,
    verdict: result.verdict,
    headline: result.headline,
    avalanche,
    roads: roadReport?.roads ?? [],
    forecast,
    coverage: result.coverage,
    reports: [] as unknown[],
    demo_data: roadReport?.demo_data ?? false,
    ref_point: district.ref_point,
    storm_warning: stormWarning(records.forecast, ref, nowIso),
    weather_warnings: records.warnings
      ? {
          fetched_at: records.warnings.fetched_at,
          source: records.warnings.source,
          // drop any that expired since the last ingest
          items: records.warnings.items.filter((w) => Date.parse(w.expires) > now.getTime()),
        }
      : null,
    nearby: records.nearby ?? null,
    live_roads: liveFresh,
  };
}
