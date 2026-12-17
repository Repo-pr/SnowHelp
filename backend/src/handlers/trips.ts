import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { contactStates, emailContacts, ensureSubscribed } from '../lib/alerts';
import { json } from '../lib/http';
import { NETWORK_LIMITS, withinLimit } from '../lib/limits';
import { getTrip, markSafe, putTrip, saveCheckIn } from '../lib/tripStore';
import {
  InputError, KEEP_DAYS, TRAIL_MAX, allClearMessage, createTrip, parseCheckIn, publicTrip, tokenMatches, trackView,
  trackingUrl, utc, viewKeyMatches, type Trip,
} from '../lib/trips';

/**
 * Dead man's switch API. See docs/API.md.
 *   POST /api/trips                  start a trip      -> { trip, token }
 *   GET  /api/trips/{id}             trip + contact confirmation states
 *   POST /api/trips/{id}/checkin     location (and optional new ETA)
 *   POST /api/trips/{id}/safe        end the trip (sends an all-clear if an alert went out)
 *   GET  /api/track/{id}?key=…       read-only live location for contacts (no token; the view key)
 * Every call except "start" needs the header  Authorization: Bearer <token>.
 */
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    const now = Date.now();
    const body = parseBody(event);
    const route = event.routeKey;

    if (route === 'POST /api/trips') {
      const { trip, token } = createTrip(body, now);
      if (!(await withinLimit('trip', event.requestContext.http.sourceIp, NETWORK_LIMITS.tripsPerHour, now))) {
        return json(429, { error: 'Too many trips started from this network in the last hour. Please try again later.' });
      }
      await putTrip(trip);
      const contacts = await ensureSubscribed(trip.contacts.map((c) => c.email));
      return json(201, { trip: publicTrip(trip), token, contacts, tracking_url: trackingUrl(trip, process.env.APP_URL) });
    }

    if (route === 'GET /api/track/{id}') {
      const id = event.pathParameters?.id ?? '';
      const t = /^[0-9a-f-]{36}$/.test(id) ? await getTrip(id) : null;
      if (!t || !viewKeyMatches(t, event.queryStringParameters?.key)) return json(404, { error: 'Tracking link not found or expired.' });
      return json(200, trackView(t, now));
    }

    const trip = await authorised(event);
    if ('statusCode' in trip) return trip;

    if (route === 'GET /api/trips/{id}') {
      return json(200, {
        trip: publicTrip(trip),
        contacts: await contactStates(trip.contacts.map((c) => c.email)),
        tracking_url: trackingUrl(trip, process.env.APP_URL),
        server_time: utc(now),
      });
    }

    if (route === 'POST /api/trips/{id}/checkin') {
      const c = parseCheckIn(trip, body, now);
      const exp = c.deadline ? Math.floor(Date.parse(c.deadline) / 1000) + KEEP_DAYS * 86_400 : undefined;
      if (!(await saveCheckIn(trip.tripId, c, exp, (trip.trail?.length ?? 0) < TRAIL_MAX))) {
        return json(409, { error: 'The trip changed meanwhile (an alert may have just been sent). Reload it.' });
      }
      const fresh = (await getTrip(trip.tripId))!;
      return json(200, { trip: publicTrip(fresh), server_time: utc(now) });
    }

    if (route === 'POST /api/trips/{id}/safe') {
      const before = await markSafe(trip.tripId, utc(now));
      if (before === null) return json(200, { trip: publicTrip(trip), all_clear_sent: false, note: 'Trip had already ended.' });
      let allClear = false;
      if (before === 'alerting' || before === 'alerted') {
        await emailContacts(trip.contacts.map((c) => c.email), allClearMessage(trip, utc(now)));
        allClear = true;
      }
      return json(200, { trip: publicTrip({ ...trip, status: 'safe', endedAt: utc(now) }), all_clear_sent: allClear });
    }

    return json(404, { error: 'Not found' });
  } catch (e) {
    if (e instanceof InputError) return json(400, { error: e.message });
    if (e instanceof SyntaxError) return json(400, { error: 'The request body must be JSON.' });
    throw e;
  }
}

function parseBody(event: APIGatewayProxyEventV2): unknown {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  if (raw.length > 64_000) throw new InputError('Request too large.');
  return JSON.parse(raw);
}

async function authorised(event: APIGatewayProxyEventV2): Promise<Trip | APIGatewayProxyResultV2 & { statusCode: number }> {
  const id = event.pathParameters?.id ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return json(404, { error: 'Trip not found.' }) as { statusCode: number };
  const token = (event.headers?.authorization ?? '').replace(/^Bearer\s+/i, '') || undefined;
  const trip = await getTrip(id);
  // Same answer for "no such trip" and "wrong token", so trip ids can't be probed
  if (!trip || !tokenMatches(trip, token)) return json(404, { error: 'Trip not found.' }) as { statusCode: number };
  return trip;
}
