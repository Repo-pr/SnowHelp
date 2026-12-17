import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { findDistrict } from '../lib/districts';
import { planDeparture, type DayPicture } from '../lib/departure';
import { json } from '../lib/http';
import { FORECAST_MAX_AGE_H } from '../lib/select';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { hoursBetween, isValidSlug, nowIst } from '../lib/time';

/** GET /api/departure?district=<slug>&start=<ISO>&duration_min=<minutes>. See docs/API.md */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const q = event.queryStringParameters ?? {};
  const slug = q.district?.trim().toLowerCase();
  const duration = q.duration_min !== undefined ? Number(q.duration_min) : Number(q.hours) * 60; // `hours` kept for old clients
  const startParam = q.start ?? q.depart;
  const now = new Date();
  const nowIso = nowIst(now);

  if (!slug || !isValidSlug(slug)) {
    return json(400, { error: 'Query parameter "district" is required, e.g. ?district=lahaul-spiti' });
  }
  if (!Number.isFinite(duration) || duration < 15 || duration > 1440) {
    return json(400, { error: 'Query parameter "duration_min" (drive time in minutes) must be from 15 to 1440' });
  }
  const startMs = startParam ? Date.parse(startParam) : now.getTime();
  if (Number.isNaN(startMs)) {
    return json(400, { error: 'Query parameter "start" must be an ISO time, e.g. 2026-12-18T08:00:00+05:30' });
  }
  const start = nowIst(new Date(startMs));
  const ahead = hoursBetween(nowIso, start);
  if (ahead < -1 || ahead > 48) {
    return json(400, { error: '"start" must be between 1 hour ago and 48 hours from now' });
  }
  const district = findDistrict(slug);
  if (!district) {
    return json(404, { error: `Unknown district "${slug}". See /api/districts for the list.` });
  }

  const records = await loadDistrict(slug);
  const forecast =
    records.forecast && hoursBetween(records.forecast.fetched_at, nowIso) <= FORECAST_MAX_AGE_H ? records.forecast : null;

  // The official picture (roads + avalanche) for each date, exactly as /api/status picks it
  const cache = new Map<string, DayPicture & { demo: boolean }>();
  const day = (date: string) => {
    let d = cache.get(date);
    if (!d) {
      const st = buildStatus(district, date, records, now);
      const hasRoads = st.roads.length > 0;
      d = {
        roads: hasRoads ? st.roads : null,
        roadsAreDemo: st.demo_data,
        avalanche: st.avalanche,
        avalancheCovered: district.dgre_name !== null,
        demo: st.demo_data,
      };
      cache.set(date, d);
    }
    return d;
  };

  const plan = planDeparture({ now: nowIso, day, forecast, lat: district.ref_point.lat, lon: district.ref_point.lon }, start, duration);
  const demo = day(start.slice(0, 10)).demo;

  return json(200, {
    district: district.name,
    state: district.state,
    as_of: nowIso,
    duration_min: duration,
    ...plan,
    demo_data: demo,
    sources: {
      road: demo ? 'demo data: hand-entered scenario' : 'district road status report',
      avalanche: 'DGRE (bulletin or NDMA SACHET alert)',
      snow: forecast ? `${forecast.source}, fetched ${forecast.fetched_at}` : null,
      daylight: 'calculated (sunrise equation, flat horizon; valleys get dark earlier)',
    },
    note: 'Road closures cannot be predicted. Snow timing is a weather-model forecast, not a guarantee.',
  });
}
