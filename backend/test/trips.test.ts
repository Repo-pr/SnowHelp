import { describe, expect, it } from 'vitest';
import {
  CLAIM_STALE_MIN, InputError, alertMessage, asciiSubject, createTrip, isDue, parseCheckIn, processDueTrips,
  tokenMatches, utc, type AlertDeps, type Trip,
} from '../src/lib/trips';

const MIN = 60_000;
const T0 = Date.parse('2026-12-18T08:00:00+05:30');

function newTrip(o: Record<string, unknown> = {}, now = T0) {
  return createTrip(
    {
      name: 'Priya', destination: 'Keylong', district: 'lahaul-spiti',
      eta: utc(T0 + 120 * MIN), grace_minutes: 30,
      contacts: [{ email: 'Friend@Example.com', phone: '+91 98765 43210' }],
      location: { lat: 32.24, lon: 77.19, accuracy_m: 25 },
      ...o,
    },
    now,
  );
}

/**
 * In-memory stand-in for DynamoDB. claim/markAlerted use the same conditions as
 * the real conditional writes in src/lib/tripStore.ts.
 */
function fakeDb(trips: Trip[]) {
  const db = new Map(trips.map((t) => [t.tripId, structuredClone(t)]));
  const sends: string[] = [];
  let failSend = false;
  const deps: AlertDeps = {
    async queryDue(nowIso) {
      return [...db.values()]
        .filter((t) => (t.status === 'active' || t.status === 'alerting') && t.deadline <= nowIso)
        .map((t) => structuredClone(t)); // a snapshot, like a real query
    },
    async claim(id, nowIso, staleBefore) {
      const t = db.get(id)!;
      const ok =
        (t.status === 'active' && t.deadline <= nowIso) ||
        (t.status === 'alerting' && !!t.alertClaimedAt && t.alertClaimedAt <= staleBefore);
      if (ok) Object.assign(t, { status: 'alerting', alertClaimedAt: nowIso });
      return ok;
    },
    async send(trip) {
      if (failSend) throw new Error('SNS down');
      sends.push(trip.tripId);
      return 'sent to 1 contact';
    },
    async markAlerted(id, claimIso, result) {
      const t = db.get(id)!;
      if (t.status === 'alerting' && t.alertClaimedAt === claimIso) Object.assign(t, { status: 'alerted', alertedAt: claimIso, alertResult: result });
    },
    log() {},
  };
  return { db, deps, sends, setFail: (v: boolean) => (failSend = v) };
}

const deadlineOf = (t: Trip) => Date.parse(t.deadline);

describe('createTrip', () => {
  it('builds an active trip: deadline = eta + grace, normalised email and phone, location stored', () => {
    const { trip, token } = newTrip();
    expect(trip.status).toBe('active');
    expect(trip.deadline).toBe(utc(T0 + 150 * MIN));
    expect(trip.contacts).toEqual([{ email: 'friend@example.com', phone: '+919876543210' }]);
    expect(trip.lastKnownLocation).toMatchObject({ lat: 32.24, lon: 77.19, accuracy_m: 25 });
    expect(tokenMatches(trip, token)).toBe(true);
    expect(tokenMatches(trip, token + 'x')).toBe(false);
    expect(tokenMatches(trip, undefined)).toBe(false);
  });

  it('rejects bad input with plain messages', () => {
    expect(() => newTrip({ eta: utc(T0 - MIN) })).toThrow(InputError);
    expect(() => newTrip({ grace_minutes: 0 })).toThrow(/grace_minutes/);
    expect(newTrip({ grace_minutes: 1 }).trip.graceMinutes).toBe(1); // test mode
    expect(() => newTrip({ contacts: [] })).toThrow(/at least 1 contact/);
    const many = Array.from({ length: 51 }, (_, i) => ({ email: `c${i}@example.com` }));
    expect(() => newTrip({ contacts: many })).toThrow(/At most 50/);
    expect(newTrip({ contacts: many.slice(0, 50) }).trip.contacts).toHaveLength(50);
    expect(() => newTrip({ contacts: [{ email: 'not-an-email' }] })).toThrow(/valid email/);
    expect(() => newTrip({ contacts: [{ email: 'a@b.co' }, { email: 'A@b.co' }] })).toThrow(/twice/);
    expect(() => newTrip({ location: { lat: 200, lon: 0 } })).toThrow(/lat/);
  });

  it('accepts an ETA written with any offset and stores it in one format (UTC)', () => {
    const { trip } = newTrip({ eta: '2026-12-18T04:30:00Z' }); // = 10:00 IST
    expect(trip.eta).toBe('2026-12-18T04:30:00.000Z');
  });
});

describe('isDue (clock edge cases)', () => {
  const { trip } = newTrip();
  const d = deadlineOf(trip);
  it('not due one millisecond before the deadline', () => expect(isDue(trip, d - 1)).toBe(false));
  it('due exactly at the deadline', () => expect(isDue(trip, d)).toBe(true));
  it('due long after the deadline (a missed scheduler run still alerts)', () => expect(isDue(trip, d + 6 * 3_600_000)).toBe(true));
  it('never due once safe or alerted', () => {
    expect(isDue({ ...trip, status: 'safe' }, d + MIN)).toBe(false);
    expect(isDue({ ...trip, status: 'alerted' }, d + MIN)).toBe(false);
  });
  it('a stuck "alerting" claim becomes due again only after it goes stale', () => {
    const claimed = { ...trip, status: 'alerting' as const, alertClaimedAt: utc(d) };
    expect(isDue(claimed, d + (CLAIM_STALE_MIN - 1) * MIN)).toBe(false);
    expect(isDue(claimed, d + CLAIM_STALE_MIN * MIN)).toBe(true);
  });
});

describe('check-ins', () => {
  it('an automatic check-in just before the deadline updates the location but does NOT stop the alert', async () => {
    const { trip } = newTrip();
    const d = deadlineOf(trip);
    const c = parseCheckIn(trip, { location: { lat: 32.3, lon: 77.2 } }, d - MIN);
    expect(c.deadline).toBeUndefined();
    Object.assign(trip, { lastCheckIn: c.lastCheckIn, lastKnownLocation: c.location });

    const f = fakeDb([trip]);
    await processDueTrips(f.deps, d);
    expect(f.sends).toEqual([trip.tripId]);
    expect(f.db.get(trip.tripId)!.lastKnownLocation).toMatchObject({ lat: 32.3, lon: 77.2 });
  });

  it('"Running late" (new ETA) just before the deadline moves the deadline, so no alert yet', async () => {
    const { trip } = newTrip();
    const d = deadlineOf(trip);
    const c = parseCheckIn(trip, { new_eta: utc(d + 60 * MIN) }, d - MIN);
    expect(c.deadline).toBe(utc(d + 90 * MIN)); // new eta + 30 min grace
    Object.assign(trip, { eta: c.eta, deadline: c.deadline });

    const f = fakeDb([trip]);
    expect((await processDueTrips(f.deps, d)).sent).toEqual([]);
    expect((await processDueTrips(f.deps, d + 90 * MIN)).sent).toEqual([trip.tripId]);
  });

  it('a new ETA is refused once the alert has gone out, and an ended trip refuses check-ins', () => {
    const { trip } = newTrip();
    expect(() => parseCheckIn({ ...trip, status: 'alerted' }, { new_eta: utc(T0 + 300 * MIN) }, T0)).toThrow(/all-clear/);
    expect(parseCheckIn({ ...trip, status: 'alerted' }, { location: { lat: 1, lon: 1 } }, T0).location).not.toBeNull();
    expect(() => parseCheckIn({ ...trip, status: 'safe' }, {}, T0)).toThrow(/ended/);
  });
});

describe('processDueTrips', () => {
  it('trip ended ("I\'m safe") before the deadline: no alert', async () => {
    const { trip } = newTrip();
    trip.status = 'safe';
    const f = fakeDb([trip]);
    expect((await processDueTrips(f.deps, deadlineOf(trip) + MIN)).sent).toEqual([]);
    expect(f.sends).toEqual([]);
  });

  it('due trip: exactly one alert, then marked alerted', async () => {
    const { trip } = newTrip();
    const f = fakeDb([trip]);
    await processDueTrips(f.deps, deadlineOf(trip) + MIN);
    expect(f.sends).toEqual([trip.tripId]);
    expect(f.db.get(trip.tripId)!.status).toBe('alerted');
  });

  it('two scheduler runs at the same moment: still exactly one alert', async () => {
    const { trip } = newTrip();
    const f = fakeDb([trip]);
    const now = deadlineOf(trip) + MIN;
    await Promise.all([processDueTrips(f.deps, now), processDueTrips(f.deps, now)]);
    expect(f.sends).toEqual([trip.tripId]);
  });

  it('runs every 5 minutes afterwards: no repeat alerts', async () => {
    const { trip } = newTrip();
    const f = fakeDb([trip]);
    for (let i = 0; i < 12; i++) await processDueTrips(f.deps, deadlineOf(trip) + i * 5 * MIN);
    expect(f.sends).toHaveLength(1);
  });

  it('"I\'m safe" pressed after the query but before the claim: no alert', async () => {
    const { trip } = newTrip();
    const f = fakeDb([trip]);
    const realClaim = f.deps.claim;
    f.deps.claim = async (...a) => {
      f.db.get(trip.tripId)!.status = 'safe'; // traveller wins the race
      return realClaim(...a);
    };
    expect((await processDueTrips(f.deps, deadlineOf(trip) + MIN)).sent).toEqual([]);
  });

  it('email service fails: no alert lost, retried once the claim is stale, still only one success', async () => {
    const { trip } = newTrip();
    const f = fakeDb([trip]);
    const d = deadlineOf(trip);
    f.setFail(true);
    await processDueTrips(f.deps, d);
    expect(f.db.get(trip.tripId)!.status).toBe('alerting');
    f.setFail(false);
    await processDueTrips(f.deps, d + 5 * MIN); // claim not stale yet: wait
    expect(f.sends).toEqual([]);
    await processDueTrips(f.deps, d + CLAIM_STALE_MIN * MIN);
    await processDueTrips(f.deps, d + (CLAIM_STALE_MIN + 5) * MIN);
    expect(f.sends).toEqual([trip.tripId]);
    expect(f.db.get(trip.tripId)!.status).toBe('alerted');
  });

  it('only due trips are alerted when several are active', async () => {
    const a = newTrip().trip;
    const b = newTrip({ eta: utc(T0 + 600 * MIN) }).trip;
    const f = fakeDb([a, b]);
    expect((await processDueTrips(f.deps, deadlineOf(a))).sent).toEqual([a.tripId]);
  });
});

describe('alert email', () => {
  it('has the last location, a Google Maps link, the deadline and 112', () => {
    const { trip } = newTrip();
    const { subject, body } = alertMessage(trip, utc(deadlineOf(trip)));
    expect(subject).toBe('SnowHelp alert: Priya has not checked in');
    expect(body).toContain('https://www.google.com/maps/search/?api=1&query=32.24%2C77.19');
    expect(body).toContain('112');
    expect(body).toMatch(/2\.5 hours before this alert/);
  });

  it('says so when no location was ever shared', () => {
    const { trip } = newTrip({ location: undefined });
    expect(alertMessage(trip, trip.deadline).body).toContain('No location was shared');
  });

  it('subjects are ASCII and at most 100 characters (an SNS rule)', () => {
    expect(asciiSubject('प्रिया  says\nhi')).toBe('says hi');
    expect(asciiSubject('x'.repeat(150))).toHaveLength(100);
  });
});

describe('live tracking link', () => {
  it('alert email includes the live tracking page next to the Google Maps link', async () => {
    const { trackingUrl } = await import('../src/lib/trips');
    const { trip } = newTrip();
    const url = trackingUrl(trip, 'https://app.example/')!;
    expect(url).toBe(`https://app.example/#track=${trip.tripId}.${trip.viewKey}`);
    const { body } = alertMessage(trip, trip.deadline, 'https://app.example');
    expect(body).toContain('https://www.google.com/maps/search/');
    expect(body).toContain(`Live location page (updates whenever their phone gets signal): ${url}`);
    expect(alertMessage(trip, trip.deadline).body).not.toContain('Live location page'); // no app URL configured
  });

  it('view key: only the right key opens the page', async () => {
    const { viewKeyMatches } = await import('../src/lib/trips');
    const { trip, token } = newTrip();
    expect(viewKeyMatches(trip, trip.viewKey)).toBe(true);
    expect(viewKeyMatches(trip, token)).toBe(false);
    expect(viewKeyMatches(trip, undefined)).toBe(false);
  });

  it('tracking view shows the trail, no contacts, and hides the location once the trip ends', async () => {
    const { trackView } = await import('../src/lib/trips');
    const { trip } = newTrip();
    const v = trackView(trip, T0);
    expect(v.trail).toHaveLength(1);
    expect(v.lastKnownLocation).toMatchObject({ lat: 32.24 });
    expect(JSON.stringify(v)).not.toContain('friend@example.com');
    const ended = trackView({ ...trip, status: 'safe' }, T0);
    expect(ended.lastKnownLocation).toBeNull();
    expect(ended.trail).toEqual([]);
  });
});
