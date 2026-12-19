import { EMAIL, InputError, LIMITS, mapsLink, asciiSubject, parseLocation, utc, type Location } from './trips';

/**
 * "I'm stranded" distress messages (POST /api/distress). Pure logic, no AWS.
 *
 * The phone makes the id (a UUID) so the same message can be retried many
 * times (Background Sync, flaky signal, a passer-by relaying the QR code)
 * and is stored and emailed only once.
 */

export const INJURIES = ['none', 'bleeding', 'broken_bone', 'head_injury', 'hypothermia', 'frostbite', 'breathing', 'unconscious', 'other'] as const;
export type Injury = (typeof INJURIES)[number];
export const FUEL = ['full', 'half', 'quarter', 'reserve', 'empty', 'no_vehicle', 'unknown'] as const;
export type Fuel = (typeof FUEL)[number];

export const INJURY_TEXT: Record<Injury, string> = {
  none: 'no injuries', bleeding: 'bleeding', broken_bone: 'broken bone', head_injury: 'head injury',
  hypothermia: 'hypothermia signs', frostbite: 'frostbite', breathing: 'breathing problems',
  unconscious: 'someone unconscious', other: 'other injury',
};
export const FUEL_TEXT: Record<Fuel, string> = {
  full: 'full tank', half: 'half tank', quarter: 'quarter tank', reserve: 'on reserve', empty: 'empty',
  no_vehicle: 'no vehicle', unknown: 'unknown',
};

export const DISTRESS_KEEP_DAYS = 365;

export interface Distress {
  id: string;
  receivedAt: string;
  /** when the person pressed the button (their phone's clock) */
  sentAt: string;
  name: string;
  location: Location | null;
  spot: string | null;
  people: number;
  injuries: Injury[];
  fuel: Fuel;
  note: string;
  contacts: string[];
  relayed: boolean;
  tripId: string | null;
  notifyResult?: string;
  /** sha256 of the sender's private key (x-sos-key header), so only the sender's phone can add contacts or cancel */
  keyHash?: string;
  /** set when the sender cancelled the SOS */
  cancelledAt?: string;
  expires_at: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SPOT = /^[a-z-]{1,12}\.[a-z-]{1,12}\.[a-z-]{1,12}$/;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

export function parseDistress(body: unknown, nowMs: number): Distress {
  const b = (body ?? {}) as Record<string, unknown>;
  const id = str(b.id, 40).toLowerCase();
  if (!UUID.test(id)) throw new InputError('id must be a UUID made by the app.');

  // The phone's clock: accept up to 7 days old (queued while offline) and 10 minutes ahead
  const sentMs = typeof b.sent_at === 'string' ? Date.parse(b.sent_at) : NaN;
  if (Number.isNaN(sentMs)) throw new InputError('sent_at must be an ISO time.');
  if (sentMs > nowMs + 10 * 60_000 || sentMs < nowMs - 7 * 86_400_000) throw new InputError('sent_at is out of range.');

  // A location can be old (last fix before the signal went), so allow up to 7 days, unlike trip check-ins
  let location: Location | null = null;
  if (b.location != null) location = parseLocation({ ...(b.location as object), at: (b.location as { at?: unknown }).at ?? b.sent_at }, nowMs, 7 * 86_400_000);

  const spot = b.spot == null || b.spot === '' ? null : str(b.spot, 40).toLowerCase();
  if (spot !== null && !SPOT.test(spot)) throw new InputError('spot must be three words separated by dots.');

  const people = b.people == null ? 1 : Number(b.people);
  if (!Number.isInteger(people) || people < 1 || people > 200) throw new InputError('people must be a whole number from 1 to 200.');

  const injuries = Array.isArray(b.injuries) ? [...new Set(b.injuries.map(String))] : [];
  for (const i of injuries) if (!(INJURIES as readonly string[]).includes(i)) throw new InputError(`Unknown injury "${i}".`);

  const fuel = (b.fuel ?? 'unknown') as string;
  if (!(FUEL as readonly string[]).includes(fuel)) throw new InputError(`Unknown fuel level "${fuel}".`);

  const rawContacts = Array.isArray(b.contacts) ? b.contacts : [];
  if (rawContacts.length > LIMITS.contactsMax) throw new InputError(`At most ${LIMITS.contactsMax} contacts.`);
  const contacts = [...new Set(rawContacts.map((c) => str(typeof c === 'string' ? c : (c as { email?: unknown })?.email, 254).toLowerCase()).filter(Boolean))];
  for (const e of contacts) if (!EMAIL.test(e)) throw new InputError(`"${e}" is not a valid email address.`);

  const tripId = b.trip_id == null ? null : str(b.trip_id, 40);
  if (tripId !== null && !UUID.test(tripId)) throw new InputError('trip_id is not valid.');

  return {
    id,
    receivedAt: utc(nowMs),
    sentAt: utc(sentMs),
    name: str(b.name, 60) || 'A SnowHelp user',
    location,
    spot,
    people,
    injuries: injuries as Injury[],
    fuel: fuel as Fuel,
    note: str(b.note, 500),
    contacts,
    relayed: b.relayed === true,
    tripId,
    expires_at: Math.floor(nowMs / 1000) + DISTRESS_KEEP_DAYS * 86_400,
  };
}

const ist = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' IST';

export function distressMessage(d: Distress): { subject: string; body: string } {
  const injured = d.injuries.filter((i) => i !== 'none');
  const loc = d.location;
  const lines = [
    `${d.name} pressed "I'm stranded" in SnowHelp at ${ist(d.sentAt)}${d.relayed ? ' (carried out and sent by a passer-by who scanned their QR code)' : ''}.`,
    '',
    loc
      ? `Location: ${loc.lat}, ${loc.lon}${loc.accuracy_m ? ` (within about ${loc.accuracy_m} m)` : ''}, fixed at ${ist(loc.at)}`
      : 'Location: not available (no GPS fix).',
    ...(loc ? [`Map: ${mapsLink(loc)}`] : []),
    ...(d.spot ? [`SnowHelp spot words: ${d.spot}`] : []),
    `People: ${d.people}`,
    `Injuries: ${injured.length ? injured.map((i) => INJURY_TEXT[i]).join(', ') : 'none reported'}`,
    `Fuel: ${FUEL_TEXT[d.fuel]}`,
    ...(d.note ? [`Message: ${d.note}`] : []),
    '',
    'What to do:',
    '1. Try to call them. Mountain roads often have no signal.',
    '2. Call 112 (India emergency) and give the location above.',
    '3. Do not drive into snowbound roads to search yourself.',
    '',
    'SnowHelp is not an emergency service. You received this because they listed you as an emergency contact.',
  ];
  return { subject: asciiSubject(`SnowHelp SOS: ${d.name} is stranded`), body: lines.join('\n') };
}

/** What anyone with the id may see: delivery status only, no personal data */
export function distressStatus(d: Pick<Distress, 'id' | 'receivedAt' | 'notifyResult' | 'cancelledAt'>) {
  return { id: d.id, received: true, received_at: d.receivedAt, notified: d.notifyResult ?? null, cancelled_at: d.cancelledAt ?? null };
}

/** The sender's private key: 16 to 128 URL-safe characters, never part of the QR link */
export const SOS_KEY = /^[A-Za-z0-9_-]{16,128}$/;

export function cancelMessage(d: Distress, nowMs: number): { subject: string; body: string } {
  return {
    subject: asciiSubject(`SnowHelp: ${d.name} cancelled their SOS`),
    body: [
      `${d.name} cancelled the SOS they sent from SnowHelp at ${ist(d.sentAt)}. They marked it as sent by mistake or no longer needed, at ${ist(utc(nowMs))}.`,
      '',
      'If you are unsure, call them. If you cannot reach them and are worried, call 112.',
    ].join('\n'),
  };
}
