import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { contactStates, emailContacts, ensureSubscribed } from '../lib/alerts';
import { createHash, timingSafeEqual } from 'node:crypto';
import { cancelMessage, distressMessage, distressStatus, parseDistress, SOS_KEY, type Distress } from '../lib/distress';
import { getDistress, putDistressOnce, setCancelled, setContacts, setKeyIfMissing, setNotifyResult } from '../lib/distressStore';
import { json } from '../lib/http';
import { NETWORK_LIMITS, withinLimit } from '../lib/limits';
import { getTrip } from '../lib/tripStore';
import { EMAIL, InputError, tokenMatches } from '../lib/trips';

/**
 * "I'm stranded" (see docs/API.md).
 *   POST /api/distress        store once and email the contacts
 *   GET  /api/distress/{id}   delivery status only (no personal data)
 *   POST /api/distress/{id}/contacts  add emails after sending (sender's key only)
 *   POST /api/distress/{id}/cancel    cancel a mistaken SOS and tell the contacts (sender's key only)
 * Retrying the same id is safe: it is stored and emailed only once.
 */
const hashKey = (k: string) => createHash('sha256').update(k).digest('hex');
function keyOf(event: APIGatewayProxyEventV2): string | null {
  const k = event.headers?.['x-sos-key'] ?? '';
  return SOS_KEY.test(k) ? k : null;
}
function ownerOk(d: Distress, key: string | null): boolean {
  if (!key || !d.keyHash) return false;
  const a = Buffer.from(hashKey(key)); const b = Buffer.from(d.keyHash);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    if (event.routeKey === 'GET /api/distress/{id}') {
      const id = (event.pathParameters?.id ?? '').toLowerCase();
      const d = /^[0-9a-f-]{36}$/.test(id) ? await getDistress(id) : null;
      return d ? json(200, distressStatus(d)) : json(404, { id, received: false });
    }

    const raw = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '{}';
    if (raw.length > 64_000) throw new InputError('Request too large.');
    const body = JSON.parse(raw);

    if (event.routeKey === 'POST /api/contacts') return await checkContacts(body, event.requestContext.http.sourceIp);

    if (event.routeKey === 'POST /api/distress/{id}/contacts' || event.routeKey === 'POST /api/distress/{id}/cancel') {
      const id = (event.pathParameters?.id ?? '').toLowerCase();
      const old = /^[0-9a-f-]{36}$/.test(id) ? await getDistress(id) : null;
      if (!old) return json(404, { id, received: false, error: 'SnowHelp has not received this SOS yet.' });
      if (!ownerOk(old, keyOf(event))) return json(403, { error: 'Only the phone that sent this SOS can change it.' });
      const ip = event.requestContext.http.sourceIp;

      if (event.routeKey.endsWith('/cancel')) {
        if (old.cancelledAt) return json(200, { ...distressStatus(old), already: true });
        const at = new Date().toISOString();
        await setCancelled(id, at);
        const result = old.contacts.length ? await emailContacts(old.contacts, cancelMessage(old, Date.now())) : 'no contacts given';
        // How many contacts had confirmed SnowHelp emails, so the app only says "emailed" when someone was
        const emailed = Number(/; (\d+) confirmed/.exec(result)?.[1] ?? 0);
        return json(200, { ...distressStatus({ ...old, cancelledAt: at }), told: result, contacts: old.contacts.length, emailed });
      }

      if (old.cancelledAt) throw new InputError('This SOS was cancelled.');
      const raw2 = Array.isArray(body.emails) ? body.emails : [];
      if (raw2.length < 1 || raw2.length > 5) throw new InputError('Send 1 to 5 email addresses.');
      const emails = [...new Set(raw2.map((e: unknown) => String(e ?? '').trim().toLowerCase()))] as string[];
      for (const e of emails) if (!EMAIL.test(e)) throw new InputError(`"${e}" is not a valid email address.`);
      const added = emails.filter((e) => !old.contacts.includes(e));
      const all = [...old.contacts, ...added].slice(0, 50);
      if (added.length) await setContacts(id, all);
      const before = await contactStates(added);
      const confirmedNow = added.filter((e) => before[e] === 'confirmed');
      if (confirmedNow.length) await emailContacts(confirmedNow, distressMessage(old));
      const allowed: string[] = [];
      for (const e of added.filter((x) => before[x] === 'not_subscribed')) {
        if (await withinLimit('newcontact', ip, NETWORK_LIMITS.newContactsPerHour)) allowed.push(e);
      }
      const states = { ...before, ...(allowed.length ? await ensureSubscribed(allowed) : {}) };
      return json(200, {
        ...distressStatus(old),
        contacts: states,
        emailed: confirmedNow.length,
        note: confirmedNow.length
          ? `Emailed this SOS to ${confirmedNow.length} new contact(s).`
          : 'Added. They get a confirmation email from AWS first, so this SOS can’t reach them yet. Text or call them too.',
      });
    }

    const d = parseDistress(body, Date.now());
    const key = keyOf(event);
    if (key) d.keyHash = hashKey(key);

    // If this was sent during a trip (with the trip's token), its contacts are included too
    if (d.tripId) {
      const trip = await getTrip(d.tripId);
      const token = (event.headers?.authorization ?? '').replace(/^Bearer\s+/i, '') || undefined;
      if (trip && tokenMatches(trip, token)) {
        d.contacts = [...new Set([...d.contacts, ...trip.contacts.map((c) => c.email.toLowerCase())])].slice(0, 50);
      } else d.tripId = null;
    }

    const isNew = await putDistressOnce(d);
    if (!isNew) {
      if (key) await setKeyIfMissing(d.id, d.keyHash!);
      const old = await getDistress(d.id);
      return json(200, { ...distressStatus(old ?? d), duplicate: true, contacts: await contactStates(old?.contacts ?? d.contacts) });
    }

    let contacts: Record<string, string> = {};
    let result = 'no contacts given';
    if (d.contacts.length) {
      const before = await contactStates(d.contacts);
      result = await emailContacts(d.contacts, distressMessage(d));
      // Anyone not yet subscribed gets AWS's confirmation email, so they can receive the next one
      // (limited per network, so the endpoint can't be used to spam strangers with AWS emails;
      //  the SOS itself is always stored and sent to confirmed contacts)
      const unsubscribed = d.contacts.filter((e) => before[e] === 'not_subscribed');
      const allowed: string[] = [];
      for (const e of unsubscribed) {
        if (await withinLimit('newcontact', event.requestContext.http.sourceIp, NETWORK_LIMITS.newContactsPerHour)) allowed.push(e);
      }
      contacts = { ...before, ...(allowed.length ? await ensureSubscribed(allowed) : {}) };
      await setNotifyResult(d.id, result);
    }
    const confirmed = Object.values(contacts).filter((s) => s === 'confirmed').length;
    return json(201, {
      ...distressStatus({ ...d, notifyResult: result }),
      contacts,
      emailed: confirmed,
      note: confirmed
        ? `Emailed ${confirmed} confirmed contact(s). Also call 112.`
        : 'Received, but no contact has confirmed email alerts yet, so nobody was emailed. Use SMS and call 112.',
    });
  } catch (e) {
    if (e instanceof InputError) return json(400, { error: e.message });
    if (e instanceof SyntaxError) return json(400, { error: 'The request body must be JSON.' });
    console.error(e);
    return json(500, { error: 'Something went wrong. Use SMS and call 112.' });
  }
}

/**
 * POST /api/contacts  { emails: string[], send_confirmation?: boolean }
 * SOS setup check: which contacts will really get an SOS email. With send_confirmation,
 * anyone not confirmed gets AWS's "Confirm subscription" email again (limited per network).
 */
export async function checkContacts(body: unknown, ip: string | undefined): Promise<APIGatewayProxyResultV2> {
  const b = (body ?? {}) as { emails?: unknown; send_confirmation?: unknown };
  if (!Array.isArray(b.emails) || b.emails.length < 1 || b.emails.length > 10) throw new InputError('Send 1 to 10 email addresses.');
  const emails = [...new Set(b.emails.map((e) => String(e).trim().toLowerCase()))];
  for (const e of emails) if (!EMAIL.test(e)) throw new InputError(`"${e}" is not a valid email address.`);
  if (!(await withinLimit('contactcheck', ip, 60))) return json(429, { error: 'Too many checks from this network. Try again in an hour.' });

  let states = await contactStates(emails);
  if (b.send_confirmation === true) {
    const allowed: string[] = [];
    for (const e of emails) {
      if (states[e] === 'confirmed') continue;
      if (await withinLimit('newcontact', ip, NETWORK_LIMITS.newContactsPerHour)) allowed.push(e);
    }
    if (allowed.length) states = { ...states, ...(await ensureSubscribed(allowed)) };
  }
  return json(200, { contacts: states });
}
