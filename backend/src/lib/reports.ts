import { createHash, randomUUID } from 'node:crypto';
import { findDistrict } from './districts';
import { InputError } from './trips';

/**
 * Crowd reports (feature 15). Travellers say what they see on the road.
 * Nobody checks them, so they are ALWAYS labelled unverified and kept apart
 * from official data. They never change the verdict.
 */

export const REPORT_KINDS = {
  blocked: 'Road blocked',
  snow: 'Heavy snow on the road',
  ice: 'Ice or black ice',
  landslide: 'Landslide or falling rocks',
  stuck: 'Vehicles stuck',
  open: 'Road open, traffic moving',
  other: 'Other',
} as const;
export type ReportKind = keyof typeof REPORT_KINDS;

export const MAX_TEXT = 140;
/** Reports are shown for 24 hours and deleted after 7 days. */
export const SHOW_HOURS = 24;
const KEEP_DAYS = 7;

/** Abuse limits (see docs/API.md). */
export const LIMITS = {
  perDevicePerHour: 3,
  perNetworkPerHour: 20, // generous: mobile networks in India put many phones behind one address
};

export interface Report {
  id: string;
  district: string;
  kind: ReportKind;
  text: string;
  at: string;
  device: string; // hash only, never shown
  expires_at: number;
}

const LINK = /(https?:|www\.|\b[a-z0-9-]+\.(com|in|net|org|io|co|me|ly)\b)/i;
const PHONE = /(\d[\s-]?){9,}/;

/** Hash an id or address so only a fingerprint is stored. */
export const fingerprint = (kind: string, value: string) =>
  createHash('sha256').update(`snowhelp:${kind}:${value}`).digest('hex').slice(0, 32);

export function parseReport(body: unknown, now: number): Report {
  const b = (body ?? {}) as Record<string, unknown>;
  const district = typeof b.district === 'string' ? b.district.trim().toLowerCase() : '';
  if (!findDistrict(district)) throw new InputError('Unknown district. See /api/districts.');

  const kind = b.kind as ReportKind;
  if (typeof kind !== 'string' || !(kind in REPORT_KINDS)) {
    throw new InputError(`kind must be one of: ${Object.keys(REPORT_KINDS).join(', ')}.`);
  }

  const text = typeof b.text === 'string' ? b.text.replace(/\s+/g, ' ').trim() : '';
  if (text.length > MAX_TEXT) throw new InputError(`Keep the note to ${MAX_TEXT} characters.`);
  if (LINK.test(text) || PHONE.test(text)) {
    throw new InputError('Please leave out links and phone numbers. Reports are public.');
  }
  if (kind === 'other' && !text) throw new InputError('Say what you saw when you pick "Other".');

  const device = typeof b.device === 'string' ? b.device : '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) throw new InputError('device must be the id the app makes.');

  return {
    id: randomUUID(),
    district,
    kind,
    text,
    at: new Date(now).toISOString(),
    device: fingerprint('device', device),
    expires_at: Math.floor(now / 1000) + KEEP_DAYS * 86_400,
  };
}

/** What anyone may see of a report (no device fingerprint). */
export function publicReport(r: Report) {
  return { id: r.id, kind: r.kind, label: REPORT_KINDS[r.kind], text: r.text, at: r.at, verified: false as const };
}

/**
 * The `reports` field of /api/status: one line per kind seen in the last 24 hours,
 * with how many different phones reported it. Newest first.
 */
export function summarise(reports: Report[], now: number) {
  const since = now - SHOW_HOURS * 3_600_000;
  const groups = new Map<ReportKind, { devices: Set<string>; at: string }>();
  for (const r of reports) {
    if (Date.parse(r.at) < since) continue;
    const g = groups.get(r.kind) ?? { devices: new Set<string>(), at: r.at };
    g.devices.add(r.device);
    if (r.at > g.at) g.at = r.at;
    groups.set(r.kind, g);
  }
  return [...groups.entries()]
    .map(([kind, g]) => ({ text: REPORT_KINDS[kind], verified: false as const, count: g.devices.size, at: g.at, kind }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** The one-hour window a rate-limit counter belongs to, e.g. 2026-12-17T15 */
export const hourWindow = (now: number) => new Date(now).toISOString().slice(0, 13);
