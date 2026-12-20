import { API_URL, loadTrip } from '../api';
import { encodeSpot } from './spotWords';

/** Settings for the stranded screen, stored on this phone only */
export interface SosSettings {
  name: string;
  smsNumbers: string[]; // people to text, e.g. +919876543210
  emails: string[]; // people to email through SnowHelp's server
}

const SETTINGS_KEY = 'snowhelp:sos-settings';
const CURRENT_KEY = 'snowhelp:distress';

export function loadSettings(): SosSettings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<SosSettings> | null;
    if (s) return { name: s.name ?? '', smsNumbers: s.smsNumbers ?? [], emails: s.emails ?? [] };
  } catch {
    /* fall through */
  }
  // First time: start from the current trip's contacts, if any
  const t = loadTrip()?.trip;
  return {
    name: t?.name ?? '',
    smsNumbers: (t?.contacts ?? []).map((c) => c.phone ?? '').filter(Boolean),
    emails: (t?.contacts ?? []).map((c) => c.email),
  };
}
export function saveSettings(s: SosSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export const INJURY_OPTIONS = [
  ['bleeding', 'Bleeding'],
  ['broken_bone', 'Broken bone'],
  ['head_injury', 'Head injury'],
  ['hypothermia', 'Very cold, shivering or confused'],
  ['frostbite', 'Frostbite'],
  ['breathing', 'Breathing problems'],
  ['unconscious', 'Someone unconscious'],
  ['other', 'Other injury'],
] as const;
export const INJURY_SHORT: Record<string, string> = {
  bleeding: 'bleeding', broken_bone: 'broken bone', head_injury: 'head injury', hypothermia: 'hypothermia',
  frostbite: 'frostbite', breathing: 'breathing problem', unconscious: 'unconscious person', other: 'injury',
};
export const FUEL_OPTIONS = [
  ['unknown', 'Not sure'],
  ['full', 'Full'],
  ['half', 'Half'],
  ['quarter', 'Quarter'],
  ['reserve', 'Reserve'],
  ['empty', 'Empty'],
  ['no_vehicle', 'No vehicle'],
] as const;

export interface Fix {
  lat: number;
  lon: number;
  accuracy_m: number;
  at: string;
}

/** The message, exactly as sent to the server, put in the QR code and summarised in the SMS */
export interface DistressPayload {
  id: string;
  sent_at: string;
  name: string;
  location: Fix | null;
  spot: string | null;
  people: number;
  injuries: string[];
  fuel: string;
  note: string;
  contacts: string[];
  trip_id?: string;
  relayed?: boolean;
}

export type LayerState = 'idle' | 'trying' | 'worked' | 'received' | 'failed' | 'queued' | 'ready' | 'unsupported';

export interface CurrentDistress {
  payload: DistressPayload;
  send: { state: LayerState; detail: string; at?: string; queued?: boolean };
  /** private to this phone, sent as x-sos-key and never put in the QR link: lets only this phone add emails or cancel */
  key?: string;
}

/** A random 32-character key for one SOS */
export function newSosKey(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function loadCurrent(): CurrentDistress | null {
  try {
    return JSON.parse(localStorage.getItem(CURRENT_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function saveCurrent(c: CurrentDistress | null) {
  if (c) localStorage.setItem(CURRENT_KEY, JSON.stringify(c));
  else localStorage.removeItem(CURRENT_KEY);
}

const uuid = () =>
  crypto.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15) >>> 0;
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });

/** GPS works without any signal: it only needs a view of the sky. */
export function getFix(timeoutMs = 20_000): Promise<Fix | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const fix = {
          lat: Math.round(p.coords.latitude * 1e5) / 1e5,
          lon: Math.round(p.coords.longitude * 1e5) / 1e5,
          accuracy_m: Math.round(p.coords.accuracy),
          at: new Date(p.timestamp).toISOString(),
        };
        localStorage.setItem('snowhelp:last-fix', JSON.stringify(fix));
        resolve(fix);
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}
export function lastFix(): Fix | null {
  try {
    return JSON.parse(localStorage.getItem('snowhelp:last-fix') ?? 'null');
  } catch {
    return null;
  }
}

export function buildPayload(f: { fix: Fix | null; people: number; injuries: string[]; fuel: string; note: string }, s: SosSettings): DistressPayload {
  const trip = loadTrip();
  const active = trip && trip.trip.status !== 'safe' ? trip.trip : null;
  return {
    id: uuid(),
    sent_at: new Date().toISOString(),
    name: s.name.trim() || active?.name || 'A SnowHelp user',
    location: f.fix,
    spot: f.fix ? encodeSpot(f.fix.lat, f.fix.lon) : null,
    people: f.people,
    injuries: f.injuries,
    fuel: f.fuel,
    note: f.note.trim().slice(0, 500),
    contacts: s.emails,
    ...(active ? { trip_id: active.tripId } : {}),
  };
}

const ist = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Short text for SMS and the plain-text QR: readable by anyone, no app needed */
export function messageText(p: DistressPayload): string {
  const inj = p.injuries.filter((i) => i !== 'none').map((i) => INJURY_SHORT[i] ?? i);
  const loc = p.location;
  return [
    `SOS ${p.name} STRANDED`,
    loc ? `GPS ${loc.lat},${loc.lon} (+/-${loc.accuracy_m}m) ${ist(loc.at)}` : 'GPS: no fix',
    ...(p.spot ? [`Spot words: ${p.spot}`] : []),
    `People ${p.people}. ${inj.length ? `Injured: ${inj.join(', ')}` : 'Injuries: none reported'}. Fuel ${p.fuel.replace('_', ' ')}.`,
    ...(p.note ? [p.note] : []),
    ...(loc ? [mapsLink(loc.lat, loc.lon)] : []),
    'Please call 112. Sent via SnowHelp',
  ].join('\n');
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** sms: link that opens the phone's messaging app with the text filled in. The user still presses send. */
export function smsLink(number: string, text: string) {
  const n = number.replace(/[^\d+]/g, '');
  return `sms:${n}${isIOS() ? '&' : '?'}body=${encodeURIComponent(text)}`;
}

/** QR "link" form: opens SnowHelp's relay page on the scanner's phone, which can send it on */
export function relayUrl(p: DistressPayload): string {
  const compact = {
    i: p.id, t: p.sent_at, n: p.name,
    l: p.location ? [p.location.lat, p.location.lon, p.location.accuracy_m, p.location.at] : null,
    s: p.spot, p: p.people, j: p.injuries, f: p.fuel, m: p.note, c: p.contacts,
  };
  const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(compact)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}/#sos=${sosSlug(p)}&d=${b64}`;
}

/** The readable start of the SOS link. Scanners show the link before opening it, so even a
 * phone that can't open the page shows who, where and how many. */
export function sosSlug(p: DistressPayload): string {
  const name = p.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'someone';
  const hurt = p.injuries.some((i) => i !== 'none');
  return [
    'HELP', name, 'STRANDED',
    ...(p.location ? [`GPS-${p.location.lat},${p.location.lon}`] : []),
    `${p.people}-people`, ...(hurt ? ['injured'] : []), 'call-112',
  ].join('_');
}

/** The packed SOS from a link's #hash, new (#sos=...&d=...) or old (#relay=...) form */
export function relayDataFromHash(hash: string): string | null {
  const m = hash.match(/^#relay=([A-Za-z0-9_-]+)$/) ?? hash.match(/^#sos=[^&]*&d=([A-Za-z0-9_-]+)$/);
  return m ? m[1] : null;
}

export function parseRelay(b64: string): DistressPayload | null {
  try {
    const json = decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));
    const c = JSON.parse(json);
    return {
      id: String(c.i), sent_at: String(c.t), name: String(c.n ?? ''),
      location: Array.isArray(c.l) ? { lat: c.l[0], lon: c.l[1], accuracy_m: c.l[2], at: c.l[3] } : null,
      spot: c.s ?? null, people: Number(c.p) || 1, injuries: Array.isArray(c.j) ? c.j : [], fuel: c.f ?? 'unknown',
      note: c.m ?? '', contacts: Array.isArray(c.c) ? c.c : [], relayed: true,
    };
  } catch {
    return null;
  }
}

// ---------- Sending ----------

/**
 * How many contacts SnowHelp actually emailed. "Received by SnowHelp" is not the same as
 * "your family was told": a contact who never confirmed AWS's email gets nothing.
 * null = the server did not say.
 */
export function emailedCount(body: { emailed?: number; contacts?: Record<string, string>; notified?: string | null }): number | null {
  if (typeof body.emailed === 'number') return body.emailed;
  if (body.contacts) return Object.values(body.contacts).filter((s) => s === 'confirmed').length;
  if (body.notified === 'no contacts given') return 0;
  const m = typeof body.notified === 'string' ? body.notified.match(/(\d+) confirmed at send time/) : null;
  return m ? Number(m[1]) : null;
}

export const NOBODY_EMAILED =
  'SnowHelp has your SOS, but nobody was emailed: no contact has confirmed email alerts yet. Text your contacts (c) and call 112.';


export interface SendResult {
  ok: boolean;
  status: number;
  body: { note?: string; error?: string; emailed?: number; duplicate?: boolean; contacts?: Record<string, string>; notified?: string | null };
}

/** Background Sync is Chrome/Edge (Android and desktop). Elsewhere we retry while the app is open. */
export const hasBackgroundSync = () => 'serviceWorker' in navigator && 'SyncManager' in window && !!navigator.serviceWorker.controller;

export async function sendDistress(p: DistressPayload, key?: string): Promise<SendResult> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (key) headers['x-sos-key'] = key;
  const trip = loadTrip();
  if (p.trip_id && trip?.trip.tripId === p.trip_id) headers.authorization = `Bearer ${trip.token}`;
  // If this fails with no signal, the service worker keeps a copy and Background Sync sends it later
  const r = await fetch(`${API_URL}/api/distress`, { method: 'POST', headers, body: JSON.stringify(p), signal: AbortSignal.timeout(15_000) });
  const body = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body };
}

/** Has the server got it? (true / false / null = could not check) */
export async function checkReceived(id: string): Promise<{ received: boolean; notified?: string | null } | null> {
  try {
    const r = await fetch(`${API_URL}/api/distress/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (r.status === 404) return { received: false };
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** Can this phone reach SnowHelp right now, and does SnowHelp already have this SOS?
 * A fresh address each time, so the offline copy kept by the service worker can't answer. */
export async function probeDistress(id: string): Promise<'received' | 'not-received' | 'offline'> {
  try {
    const r = await fetch(`${API_URL}/api/distress/${encodeURIComponent(id)}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    if (r.status === 404) return 'not-received';
    if (!r.ok) return 'not-received';
    const b = await r.json().catch(() => ({}));
    return b.received ? 'received' : 'not-received';
  } catch {
    return 'offline';
  }
}

/** A full Google Maps link that drops a pin on the exact spot. The https:// matters:
 * without it, QR scanners treat the text as a search and open google.com. */
export function mapsLink(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lon}`;
}

// ---------- Contact check (SOS setup) ----------

export type ContactCheckState = 'confirmed' | 'pending' | 'not_subscribed';

/** Which of these emails will really get an SOS email. With sendConfirmation, unconfirmed ones get AWS's email again. */
export async function checkContacts(emails: string[], sendConfirmation = false): Promise<Record<string, ContactCheckState>> {
  const r = await fetch(`${API_URL}/api/contacts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ emails: emails.slice(0, 10), send_confirmation: sendConfirmation }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? `Error ${r.status}`);
  return body.contacts ?? {};
}

/** Add emails to an SOS that SnowHelp already has (only the phone that sent it, by its key). */
export async function addSosContacts(id: string, key: string, emails: string[]): Promise<{ ok: boolean; status: number; body: { emailed?: number; note?: string; error?: string; contacts?: Record<string, string> } }> {
  const r = await fetch(`${API_URL}/api/distress/${encodeURIComponent(id)}/contacts`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-sos-key': key }, body: JSON.stringify({ emails }), signal: AbortSignal.timeout(15_000),
  });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
}

/** Cancel a mistaken SOS: SnowHelp marks it cancelled and emails the contacts that it was cancelled. */
export async function cancelSos(id: string, key: string): Promise<{ ok: boolean; status: number; body: { error?: string; cancelled_at?: string | null; told?: string; contacts?: number; emailed?: number } }> {
  const r = await fetch(`${API_URL}/api/distress/${encodeURIComponent(id)}/cancel`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-sos-key': key }, body: '{}', signal: AbortSignal.timeout(15_000),
  });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
}

const PENDING_CANCEL_KEY = 'snowhelp:sos-pending-cancel';

/** An SOS cancelled before it reached SnowHelp may still be sent later by the browser's queue: remember it. */
export function rememberPendingCancel(id: string, key: string) {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_CANCEL_KEY) ?? '[]') as { id: string; key: string }[];
    localStorage.setItem(PENDING_CANCEL_KEY, JSON.stringify([...list.filter((x) => x.id !== id), { id, key }].slice(-5)));
  } catch { /* private mode */ }
}

/** If a cancelled SOS did reach SnowHelp after all, cancel it there too (so contacts are told). */
export async function flushPendingCancels() {
  let list: { id: string; key: string }[] = [];
  try { list = JSON.parse(localStorage.getItem(PENDING_CANCEL_KEY) ?? '[]'); } catch { return; }
  if (!list.length || !navigator.onLine) return;
  const keep: typeof list = [];
  for (const x of list) {
    const s = await checkReceived(x.id);
    if (s === null) keep.push(x); // could not check: try later
    else if (s.received) { try { const r = await cancelSos(x.id, x.key); if (!r.ok && r.status >= 500) keep.push(x); } catch { keep.push(x); } }
    else keep.push(x); // not arrived yet: it may still come
  }
  localStorage.setItem(PENDING_CANCEL_KEY, JSON.stringify(keep));
}
