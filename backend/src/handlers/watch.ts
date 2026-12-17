import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { emailContacts, ensureSubscribed } from '../lib/alerts';
import { deleteWatch, putWatch, takeToken } from '../lib/communityStore';
import { DISTRICTS, findDistrict } from '../lib/districts';
import { json } from '../lib/http';
import { fingerprint, hourWindow } from '../lib/reports';
import { InputError } from '../lib/trips';
import { newWatchIds, parseWatch, unsubscribeUrl, welcomeMessage } from '../lib/watch';

const LIMIT_DEVICE = 5;
const LIMIT_NETWORK = 20;

/**
 * Route alerts (see docs/API.md). Switched on and off by the RouteAlerts parameter.
 *   POST /api/watch              { email, district | route, device }
 *   GET  /api/watch/{id}/off?k=  a page with a "Stop alerts" button
 *   POST /api/watch/{id}/off?k=  stops the alerts
 * (GET only shows a button, because mail scanners open links by themselves.)
 */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  if (process.env.WATCH_ENABLED !== 'on') return json(404, { error: 'Route alerts are switched off.' });
  try {
    const now = Date.now();
    if (event.routeKey.endsWith('/off')) return await unsubscribe(event);

    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '{}';
    if (raw.length > 2_000) throw new InputError('Request too large.');
    const req = parseWatch(JSON.parse(raw));

    const window = hourWindow(now);
    const ip = event.requestContext.http.sourceIp ?? 'unknown';
    if (!(await takeToken(`wd:${fingerprint('device', req.device)}`, window, LIMIT_DEVICE, now))
      || !(await takeToken(`wn:${fingerprint('ip', ip)}`, window, LIMIT_NETWORK, now))) {
      return json(429, { error: 'Too many alert sign-ups in the last hour. Please try again later.' });
    }

    const { id, key } = newWatchIds();
    const api_base = `https://${event.requestContext.domainName}`;
    const created_at = new Date(now).toISOString();
    for (const district of req.districts) {
      await putWatch({ id, district, email: req.email, route: req.route?.name ?? null, offKey: key, api_base, created_at });
    }

    const what = req.route ? req.route.name : findDistrict(req.districts[0])!.name;
    const state = (await ensureSubscribed([req.email]))[req.email];
    // Already confirmed with AWS: tell them at once, with a way out (someone else may have typed their address).
    if (state === 'confirmed') {
      await emailContacts([req.email], welcomeMessage(what, process.env.APP_URL ?? '', unsubscribeUrl(api_base, id, key)));
    }
    return json(201, {
      id,
      watching: what,
      districts: req.districts,
      email_state: state,
      note: state === 'confirmed'
        ? `Alerts are on. ${req.email} has an email confirming it.`
        : `Almost done: open the email from AWS Notifications sent to ${req.email} and tap "Confirm subscription". Until then no alerts can reach you.`,
    });
  } catch (e) {
    if (e instanceof InputError) return json(400, { error: e.message });
    if (e instanceof SyntaxError) return json(400, { error: 'The request body must be JSON.' });
    console.error(e);
    return json(500, { error: 'Could not set up the alert. The rest of SnowHelp is not affected.' });
  }
}

async function unsubscribe(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const id = (event.pathParameters?.id ?? '').toLowerCase();
  const key = event.queryStringParameters?.k ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[A-Za-z0-9_-]{10,64}$/.test(key)) return page(400, 'This link is not valid.');

  if (event.requestContext.http.method === 'GET') {
    return page(200, 'Stop SnowHelp road alerts for this subscription?',
      `<form method="post"><button type="submit" style="font-size:1.2rem;padding:.6rem 1.2rem">Stop alerts</button></form>`);
  }
  let removed = 0;
  for (const d of DISTRICTS) if (await deleteWatch(d.slug, id, key)) removed++;
  return page(200, removed ? 'Done. You will get no more alerts for this subscription.' : 'These alerts were already stopped.');
}

function page(statusCode: number, message: string, extra = ''): APIGatewayProxyResultV2 {
  const esc = message.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  return {
    statusCode,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>SnowHelp alerts</title>` +
      `<body style="font-family:system-ui;max-width:32rem;margin:2rem auto;padding:0 1rem"><h1>SnowHelp</h1><p>${esc}</p>${extra}</body>`,
  };
}
