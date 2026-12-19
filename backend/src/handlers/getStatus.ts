import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { DISTRICTS, findDistrict } from '../lib/districts';
import { overviewOf } from '../lib/overview';
import { json } from '../lib/http';
import { listReports } from '../lib/communityStore';
import { SHOW_HOURS, summarise } from '../lib/reports';
import { buildStatus } from '../lib/status';
import { loadDistrict } from '../lib/store';
import { isValidDate, isValidSlug, todayIst } from '../lib/time';

/** GET /api/status?district=<slug>&date=<YYYY-MM-DD>. See docs/API.md */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  if (event.routeKey === 'GET /api/overview') {
    // Home screen bulletin: every district's verdict and the official alerts in force, in one call
    const date = todayIst();
    const statuses = await Promise.all(DISTRICTS.map(async (d) => ({ ...buildStatus(d, date, await loadDistrict(d.slug)), slug: d.slug })));
    return json(200, overviewOf(statuses, new Date().toISOString()));
  }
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
  const status = buildStatus(district, date, records);
  status.reports = await crowdSummary(slug);
  return json(200, status);
}

/**
 * Unverified crowd reports, summarised (feature 15). Behind the CrowdReports switch.
 * Any failure or a slow answer gives an empty list: the verdict never waits on this.
 */
async function crowdSummary(slug: string): Promise<unknown[]> {
  if (process.env.REPORTS_ENABLED !== 'on' || !process.env.COMMUNITY_TABLE) return [];
  const now = Date.now();
  try {
    const reports = await Promise.race([
      listReports(slug, new Date(now - SHOW_HOURS * 3_600_000).toISOString()),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('reports timed out')), 1500)),
    ]);
    return summarise(reports, now);
  } catch (e) {
    console.warn('crowd reports skipped:', (e as Error).message);
    return [];
  }
}
