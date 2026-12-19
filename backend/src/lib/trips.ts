import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

/**
 * Dead man's switch (feature 3), ETA-based. Pure logic: no AWS here, so every
 * rule is unit-tested (test/trips.test.ts).
 *
 * The rule: a trip is DUE when it is still active and the clock has reached
 * deadline = eta + grace. Only the traveller can stop it, by pressing
 * "I'm safe" or by setting a new ETA. Automatic check-ins (the app sending
 * its location whenever it has signal) update the last known location but do
 * NOT postpone the alert: a phone left in a car can still have signal while
 * the person in it is unconscious from carbon monoxide.
 *
 * Exactly one alert: the scheduler first CLAIMS a due trip with a conditional
 * write (active -> alerting). Only the run whose claim succeeds sends email.
 * After sending it marks the trip "alerted". If a run crashes between the claim
 * and "alerted", the claim goes stale after CLAIM_STALE_MIN and the next run
 * retries, because a lost alert is worse than a repeated one.
 */

export type TripStatus = 'active' | 'alerting' | 'alerted' | 'safe';

export interface Contact {
  email: string;
  phone?: string; // E.164. Used by the app's own SMS button; AWS SMS is blocked in our account
}

export interface Location {
  lat: number;
  lon: number;
  accuracy_m: number | null;
  at: string; // server time when received
}

export interface Trip {
  tripId: string;
  tokenHash: string;
  name: string;
  destination: string;
  district: string | null;
  contacts: Contact[];
  eta: string; // ISO UTC
  graceMinutes: number;
  deadline: string; // ISO UTC, eta + grace (GSI sort key: same format everywhere)
  status: TripStatus;
  createdAt: string;
  lastCheckIn: string | null;
  lastKnownLocation: Location | null;
  /** Every location received, oldest first (for the live map) */
  trail?: Location[];
  /** Read-only key for the live tracking page shared with contacts */
  viewKey?: string;
  checkIns: number;
  alertClaimedAt?: string;
  alertedAt?: string;
  alertResult?: string;
  endedAt?: string;
  expires_at: number; // DynamoDB TTL (epoch seconds)
}

export const LIMITS = {
  // Not a product limit: a technical ceiling so one request can't make AWS email
  // thousands of strangers, and so starting a trip fits in the API's 30 s timeout.
  contactsMax: 50,
  graceMin: 1, // 1 min only offered in the app's test mode (?test=1), so the switch can be tested in minutes
  graceMax: 240,
  etaMinAheadMin: 1,
  etaMaxAheadH: 48,
};
export const CLAIM_STALE_MIN = 10;
export const KEEP_DAYS = 365; // trips (and locations) delete themselves 1 year after the deadline

const MIN = 60_000;
/** One timestamp format for every stored time, so string comparison = time comparison */
export const utc = (ms: number) => new Date(ms).toISOString();
const ms = (iso: string) => Date.parse(iso);

export class InputError extends Error {}

// ---------- tokens ----------
export function newToken() {
  return randomBytes(32).toString('base64url');
}
export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
export function tokenMatches(trip: Pick<Trip, 'tokenHash'>, token: string | undefined): boolean {
  if (!token) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(trip.tokenHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- validation ----------
export const EMAIL = /^[^\s@<>()[\],;:"]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const PHONE = /^\+[1-9]\d{7,14}$/;
const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

function parseTime(v: unknown, name: string): number {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  if (Number.isNaN(t)) throw new InputError(`"${name}" must be an ISO time, e.g. 2026-12-18T14:00:00+05:30`);
  return t;
}

function checkEta(etaMs: number, nowMs: number) {
  if (etaMs < nowMs + LIMITS.etaMinAheadMin * MIN) throw new InputError('The ETA must be in the future.');
  if (etaMs > nowMs + LIMITS.etaMaxAheadH * 60 * MIN) throw new InputError(`The ETA must be within ${LIMITS.etaMaxAheadH} hours.`);
}

/**
 * Validate a location. The time is the server's "now", unless maxAgeMs is given:
 * then the phone's own fix time (o.at) is kept if it is within maxAgeMs of now.
 */
export function parseLocation(v: unknown, nowMs: number, maxAgeMs?: number): Location | null {
  if (v === undefined || v === null) return null;
  const o = v as Record<string, unknown>;
  const lat = Number(o.lat);
  const lon = Number(o.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new InputError('"location" needs lat (-90..90) and lon (-180..180).');
  }
  const acc = Number(o.accuracy_m);
  return {
    lat: Math.round(lat * 1e5) / 1e5,
    lon: Math.round(lon * 1e5) / 1e5,
    accuracy_m: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : null,
    at: utc(fixTime(o.at, nowMs, maxAgeMs)),
  };
}

function fixTime(at: unknown, nowMs: number, maxAgeMs?: number): number {
  if (maxAgeMs === undefined || typeof at !== 'string') return nowMs;
  const t = Date.parse(at);
  return Number.isNaN(t) || t > nowMs + 10 * MIN || t < nowMs - maxAgeMs ? nowMs : Math.min(t, nowMs);
}

/** POST /api/trips body -> new trip. Returns the trip and the secret token (shown to the traveller once). */
export function createTrip(body: unknown, nowMs: number): { trip: Trip; token: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const etaMs = parseTime(b.eta, 'eta');
  checkEta(etaMs, nowMs);

  const grace = Number(b.grace_minutes);
  if (!Number.isInteger(grace) || grace < LIMITS.graceMin || grace > LIMITS.graceMax) {
    throw new InputError(`"grace_minutes" must be a whole number from ${LIMITS.graceMin} to ${LIMITS.graceMax}.`);
  }

  if (!Array.isArray(b.contacts) || b.contacts.length < 1 || b.contacts.length > LIMITS.contactsMax) {
    throw new InputError(Array.isArray(b.contacts) && b.contacts.length ? `At most ${LIMITS.contactsMax} contacts per trip.` : 'Add at least 1 contact.');
  }
  const seen = new Set<string>();
  const contacts: Contact[] = b.contacts.map((c: unknown, i: number) => {
    const o = (c ?? {}) as Record<string, unknown>;
    const email = clean(o.email, 254).toLowerCase();
    if (!EMAIL.test(email)) throw new InputError(`Contact ${i + 1}: enter a valid email address.`);
    if (seen.has(email)) throw new InputError(`Contact ${i + 1}: ${email} is listed twice.`);
    seen.add(email);
    const phone = clean(o.phone, 20).replace(/[\s-]/g, '');
    if (phone && !PHONE.test(phone)) throw new InputError(`Contact ${i + 1}: phone must look like +919876543210.`);
    return phone ? { email, phone } : { email };
  });

  const district = clean(b.district, 40).toLowerCase();
  const deadlineMs = etaMs + grace * MIN;
  const token = newToken();
  const location = parseLocation(b.location, nowMs);
  const trip: Trip = {
    tripId: randomUUID(),
    tokenHash: hashToken(token),
    name: clean(b.name, 60) || 'A SnowHelp traveller',
    destination: clean(b.destination, 80) || 'their destination',
    district: /^[a-z]+(-[a-z]+)*$/.test(district) ? district : null,
    contacts,
    eta: utc(etaMs),
    graceMinutes: grace,
    deadline: utc(deadlineMs),
    status: 'active',
    createdAt: utc(nowMs),
    lastCheckIn: location ? utc(nowMs) : null,
    lastKnownLocation: location,
    trail: location ? [location] : [],
    viewKey: randomBytes(18).toString('base64url'),
    checkIns: location ? 1 : 0,
    expires_at: Math.floor(deadlineMs / 1000) + KEEP_DAYS * 86_400,
  };
  return { trip, token };
}

/**
 * POST /api/trips/{id}/checkin body -> what to change.
 * `new_eta` is only sent when the traveller taps "Running late"; that is the
 * one check-in that moves the deadline.
 */
export function parseCheckIn(trip: Trip, body: unknown, nowMs: number) {
  const b = (body ?? {}) as Record<string, unknown>;
  const location = parseLocation(b.location, nowMs);
  let eta: string | undefined;
  let deadline: string | undefined;
  if (b.new_eta !== undefined) {
    if (trip.status !== 'active') {
      throw new InputError('An alert has already been sent for this trip. Press "I\'m safe" to send your contacts an all-clear.');
    }
    const etaMs = parseTime(b.new_eta, 'new_eta');
    checkEta(etaMs, nowMs);
    eta = utc(etaMs);
    deadline = utc(etaMs + trip.graceMinutes * MIN);
  }
  if (trip.status === 'safe') throw new InputError('This trip has ended.');
  return { lastCheckIn: utc(nowMs), location, eta, deadline };
}

// ---------- the scheduler's rules ----------

/** Is this trip due for an alert at `nowMs`? (mirrors the DynamoDB claim condition) */
export function isDue(trip: Pick<Trip, 'status' | 'deadline' | 'alertClaimedAt'>, nowMs: number): boolean {
  if (trip.status === 'active') return ms(trip.deadline) <= nowMs;
  if (trip.status === 'alerting') return !!trip.alertClaimedAt && ms(trip.alertClaimedAt) <= nowMs - CLAIM_STALE_MIN * MIN;
  return false;
}

export interface AlertDeps {
  /** Candidates: active or alerting trips whose deadline <= now (from the GSI) */
  queryDue(nowIso: string): Promise<Trip[]>;
  /** Conditional write: succeeds only if isDue(trip, now) is still true in the database. Returns false if someone else won. */
  claim(tripId: string, nowIso: string, staleBeforeIso: string): Promise<boolean>;
  send(trip: Trip, nowIso: string): Promise<string>;
  /** Conditional write: alerting -> alerted, only if our claim is still the current one */
  markAlerted(tripId: string, claimIso: string, result: string): Promise<void>;
  log(msg: string): void;
}

/** One scheduler run. Safe to run twice at once: only the winner of the claim sends. */
export async function processDueTrips(deps: AlertDeps, nowMs: number): Promise<{ sent: string[]; skipped: string[] }> {
  const nowIso = utc(nowMs);
  const staleBefore = utc(nowMs - CLAIM_STALE_MIN * MIN);
  const sent: string[] = [];
  const skipped: string[] = [];
  for (const trip of await deps.queryDue(nowIso)) {
    if (!isDue(trip, nowMs)) {
      skipped.push(trip.tripId);
      continue;
    }
    if (!(await deps.claim(trip.tripId, nowIso, staleBefore))) {
      skipped.push(trip.tripId); // another run claimed it, or the traveller pressed "I'm safe" just now
      continue;
    }
    try {
      const result = await deps.send(trip, nowIso);
      await deps.markAlerted(trip.tripId, nowIso, result);
      sent.push(trip.tripId);
    } catch (err) {
      // Left as "alerting": the next run after CLAIM_STALE_MIN retries.
      deps.log(`alert for ${trip.tripId} failed, will retry: ${(err as Error).message}`);
    }
  }
  return { sent, skipped };
}

// ---------- messages ----------
const ist = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }) + ' IST';

export function mapsLink(l: Pick<Location, 'lat' | 'lon'>) {
  return `https://www.google.com/maps/search/?api=1&query=${l.lat}%2C${l.lon}`;
}

/** SNS email subjects must be ASCII, at most 100 characters, one line */
export function asciiSubject(s: string) {
  return s.replace(/\s/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);
}

export const TRAIL_MAX = 2000; // points kept per trip (one every 10 min = about 2 weeks)

/** Link to the live tracking page, or null if the app URL is not configured */
export function trackingUrl(trip: Pick<Trip, 'tripId' | 'viewKey'>, appUrl: string | undefined): string | null {
  if (!appUrl || !trip.viewKey) return null;
  // In the #fragment, so the key never reaches any server log
  return `${appUrl.replace(/\/$/, '')}/#track=${trip.tripId}.${trip.viewKey}`;
}

export function viewKeyMatches(trip: Pick<Trip, 'viewKey'>, key: string | undefined): boolean {
  if (!key || !trip.viewKey) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(trip.viewKey);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * What a contact with the tracking link may see. No contact list, no token.
 * Once the traveller presses "I'm safe", the location is no longer shown.
 */
export function trackView(trip: Trip, nowMs: number) {
  const ended = trip.status === 'safe';
  return {
    name: trip.name,
    destination: trip.destination,
    eta: trip.eta,
    deadline: trip.deadline,
    status: trip.status,
    alertedAt: trip.alertedAt ?? null,
    endedAt: trip.endedAt ?? null,
    lastCheckIn: trip.lastCheckIn,
    lastKnownLocation: ended ? null : trip.lastKnownLocation,
    trail: ended ? [] : (trip.trail ?? (trip.lastKnownLocation ? [trip.lastKnownLocation] : [])),
    server_time: utc(nowMs),
    note: ended
      ? 'The traveller pressed "I\'m safe", so their location is no longer shared.'
      : 'Location updates whenever their phone has signal and SnowHelp is open. In an emergency call 112.',
  };
}

export function alertMessage(trip: Trip, nowIso: string, appUrl?: string): { subject: string; body: string } {
  const who = asciiSubject(trip.name) || 'A SnowHelp traveller';
  const loc = trip.lastKnownLocation;
  const ageH = loc ? (ms(nowIso) - ms(loc.at)) / 3_600_000 : 0;
  const age = loc ? (ageH < 1 ? `${Math.max(1, Math.round(ageH * 60))} minutes` : `${Math.round(ageH * 10) / 10} hours`) : '';
  const lines = [
    'SNOWHELP SAFETY ALERT',
    '',
    `${trip.name} started a trip to ${trip.destination} and has not checked in as safe.`,
    `They expected to arrive by ${ist(trip.eta)}. SnowHelp waited ${trip.graceMinutes} more minutes, until ${ist(trip.deadline)}.`,
    '',
    loc
      ? `Last known location: ${loc.lat}, ${loc.lon}${loc.accuracy_m ? ` (accurate to about ${loc.accuracy_m} m)` : ''}, sent ${ist(loc.at)}, ${age} before this alert.`
      : 'No location was shared during this trip.',
    ...(loc ? [`Map: ${mapsLink(loc)}`] : []),
    ...(trackingUrl(trip, appUrl)
      ? [`Live location page (updates whenever their phone gets signal): ${trackingUrl(trip, appUrl)}`]
      : []),
    '',
    'What to do now:',
    '1. Try calling them. Mountain roads often have no signal, so no answer does not always mean danger.',
    '2. If you cannot reach them, call 112 (India emergency) and give the location above.',
    '3. Do not drive into snowbound roads to search yourself.',
    '',
    `This message was sent automatically because ${trip.name} did not press "I'm safe" in time.`,
    'If they do later, you will get an all-clear email. SnowHelp is not an emergency service.',
  ];
  return { subject: asciiSubject(`SnowHelp alert: ${who} has not checked in`), body: lines.join('\n') };
}

export function allClearMessage(trip: Trip, nowIso: string): { subject: string; body: string } {
  const who = asciiSubject(trip.name) || 'A SnowHelp traveller';
  return {
    subject: asciiSubject(`SnowHelp all-clear: ${who} is safe`),
    body: [
      'SNOWHELP ALL-CLEAR',
      '',
      `${trip.name} pressed "I'm safe" at ${ist(nowIso)}.`,
      'The earlier alert about their trip is over. Thank you for looking out for them.',
    ].join('\n'),
  };
}

/** What the traveller's app may see (never the token hash) */
export function publicTrip(trip: Trip) {
  const { tokenHash: _hidden, expires_at: _ttl, ...rest } = trip;
  return rest;
}
