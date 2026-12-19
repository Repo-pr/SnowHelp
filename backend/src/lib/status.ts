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

  const result = computeVerdict({
    avalanche,
    avalancheCovered: district.dgre_name !== null,
    roads: roadReport?.roads ?? null,
    roadsAreDemo: roadReport?.demo_data ?? false,
    forecast,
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
  };
}
