import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { findDistrict } from '../lib/districts';
import { json } from '../lib/http';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { isValidDate, isValidSlug, todayIst } from '../lib/time';

/** GET /api/status?district=<slug>&date=<YYYY-MM-DD>. See docs/API.md */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const slug = event.queryStringParameters?.district?.trim().toLowerCase();
  const date = event.queryStringParameters?.date ?? todayIst();

  if (!slug || !isValidSlug(slug)) {
    return json(400, { error: 'Query parameter "district" is required, e.g. ?district=lahaul-spiti' });
  }
  if (!isValidDate(date)) {
    return json(400, { error: 'Query parameter "date" must look like YYYY-MM-DD' });
  }
  const district = findDistrict(slug);
  if (!district) {
    return json(404, { error: `Unknown district "${slug}". See /api/districts for the list.` });
  }

  const records = await loadDistrict(slug);
  return json(200, buildStatus(district, date, records));
}
