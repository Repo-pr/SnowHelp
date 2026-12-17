import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { listReports, putReport, takeToken } from '../lib/communityStore';
import { findDistrict } from '../lib/districts';
import { json } from '../lib/http';
import { LIMITS, SHOW_HOURS, fingerprint, hourWindow, parseReport, publicReport, summarise } from '../lib/reports';
import { InputError } from '../lib/trips';

const NOTE =
  'Unverified reports from other SnowHelp users in the last 24 hours. Nobody has checked them. ' +
  'Official information comes first; follow police and district administration instructions.';

/**
 * Crowd reports (see docs/API.md). Switched on and off by the CrowdReports
 * parameter of the stack; when off, both routes answer 404.
 *   GET  /api/reports?district=<slug>
 *   POST /api/reports   { district, kind, text?, device }
 */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  if (process.env.REPORTS_ENABLED !== 'on') return json(404, { error: 'Crowd reports are switched off.' });
  try {
    const now = Date.now();

    if (event.requestContext.http.method === 'GET') {
      const slug = (event.queryStringParameters?.district ?? '').trim().toLowerCase();
      if (!findDistrict(slug)) return json(400, { error: 'Query parameter "district" must be a known district.' });
      const reports = await listReports(slug, new Date(now - SHOW_HOURS * 3_600_000).toISOString());
      return json(200, {
        district: slug,
        verified: false,
        note: NOTE,
        summary: summarise(reports, now),
        reports: reports.map(publicReport),
      }, 30);
    }

    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '{}';
    if (raw.length > 2_000) throw new InputError('Request too large.');
    const report = parseReport(JSON.parse(raw), now);

    // Abuse limits: per phone (the app's own id) and per network address. Only hashes are stored.
    const window = hourWindow(now);
    const ip = event.requestContext.http.sourceIp ?? 'unknown';
    if (!(await takeToken(`d:${report.device}`, window, LIMITS.perDevicePerHour, now))) {
      return json(429, { error: `You can send ${LIMITS.perDevicePerHour} reports an hour. Please try again later.` });
    }
    if (!(await takeToken(`n:${fingerprint('ip', ip)}`, window, LIMITS.perNetworkPerHour, now))) {
      return json(429, { error: 'Too many reports from this network in the last hour. Please try again later.' });
    }

    await putReport(report);
    return json(201, { report: publicReport(report), note: NOTE });
  } catch (e) {
    if (e instanceof InputError) return json(400, { error: e.message });
    if (e instanceof SyntaxError) return json(400, { error: 'The request body must be JSON.' });
    console.error(e);
    return json(500, { error: 'Could not save the report. The road verdict is not affected.' });
  }
}
