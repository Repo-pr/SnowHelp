import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { findDistrict } from '../lib/districts';
import { planDeparture } from '../lib/departure';
import { json } from '../lib/http';
import { FORECAST_MAX_AGE_H } from '../lib/select';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { hoursBetween, isValidSlug, nowIst } from '../lib/time';

/** GET /api/departure?district=<slug>&depart=<ISO>&hours=<travel hours>. See docs/API.md */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const q = event.queryStringParameters ?? {};
  const slug = q.district?.trim().toLowerCase();
  const hours = Number(q.hours);
  const now = new Date();

  if (!slug || !isValidSlug(slug)) {
    return json(400, { error: 'Query parameter "district" is required, e.g. ?district=lahaul-spiti' });
  }
  if (!Number.isFinite(hours) || hours < 0.5 || hours > 24) {
    return json(400, { error: 'Query parameter "hours" (travel time) must be a number from 0.5 to 24' });
  }
  const departMs = q.depart ? Date.parse(q.depart) : now.getTime();
  if (Number.isNaN(departMs)) {
    return json(400, { error: 'Query parameter "depart" must be an ISO time, e.g. 2026-12-18T08:00:00+05:30' });
  }
  const depart = nowIst(new Date(departMs));
  const ahead = hoursBetween(nowIst(now), depart);
  if (ahead < -1 || ahead > 48) {
    return json(400, { error: '"depart" must be between 1 hour ago and 48 hours from now' });
  }
  const district = findDistrict(slug);
  if (!district) {
    return json(404, { error: `Unknown district "${slug}". See /api/districts for the list.` });
  }

  const records = await loadDistrict(slug);
  const status = buildStatus(district, depart.slice(0, 10), records, now);
  const fresh =
    records.forecast && hoursBetween(records.forecast.fetched_at, nowIst(now)) <= FORECAST_MAX_AGE_H
      ? records.forecast
      : null;

  const plan = planDeparture({
    roadVerdict: status.verdict,
    headline: status.headline,
    depart,
    hours,
    forecast: fresh,
    avalanche: status.avalanche,
    lat: district.ref_point.lat,
    lon: district.ref_point.lon,
  });

  return json(200, {
    district: district.name,
    state: district.state,
    as_of: nowIst(now),
    ...plan,
    road_verdict: status.verdict,
    demo_data: status.demo_data,
    sources: {
      road: status.demo_data ? 'demo data: hand-entered scenario' : 'district road status report',
      snow: fresh ? `${fresh.source}, fetched ${fresh.fetched_at}` : null,
      sunset: 'calculated (sunrise equation, flat horizon; valleys get dark earlier)',
    },
    note: 'Road closures cannot be predicted. Snow timing is a weather-model forecast, not a guarantee.',
  });
}
