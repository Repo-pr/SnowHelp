import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { findDistrict } from '../lib/districts';
import { driveTime, searchPlaces } from '../lib/geo';
import { json } from '../lib/http';
import { withinLimit } from '../lib/limits';

/**
 * GET /api/places?q=<text>[&near=lat,lon]       -> { places: [{ name, label, lat, lon }] }
 * GET /api/route?from=lat,lon&district=<slug>   -> { duration_min, distance_km, source } or 404 when no road route
 */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const q = event.queryStringParameters ?? {};
  const ip = event.requestContext.http.sourceIp;
  try {
    if (!(await withinLimit('geo', ip, 120))) return json(429, { error: 'Too many lookups from this network. Try again in an hour.' });
    if (event.routeKey === 'GET /api/places') {
      const text = String(q.q ?? '').trim();
      if (text.length < 2 || text.length > 80) return json(400, { error: 'Type 2 to 80 characters.' });
      const near = parsePoint(q.near);
      return json(200, { places: await searchPlaces(text, near ?? undefined) });
    }
    const from = parsePoint(q.from);
    const district = findDistrict(String(q.district ?? ''));
    if (!from) return json(400, { error: '"from" must be lat,lon.' });
    if (!district) return json(404, { error: 'Unknown district' });
    const r = await driveTime(from, district.ref_point);
    if (!r) return json(404, { error: `No road route found to ${district.name}.` });
    return json(200, { ...r, to: district.ref_point.name ?? district.name });
  } catch (e) {
    console.error('geo failed', (e as Error).name, (e as Error).message);
    return json(502, { error: 'Route lookup is not available right now. Set the drive time yourself.' });
  }
}

export function parsePoint(s: string | undefined): { lat: number; lon: number } | null {
  if (!s) return null;
  const [a, b] = s.split(',').map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return { lat: a, lon: b };
}
