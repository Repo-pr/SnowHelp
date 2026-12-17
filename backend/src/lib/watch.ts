import { randomBytes, randomUUID } from 'node:crypto';
import routesData from '../../../data/routes.json';
import { findDistrict } from './districts';
import { InputError } from './trips';

/**
 * Route alerts (feature 14): email me when the verdict for a district,
 * or for any district on a named route, changes.
 */
export interface Route {
  id: string;
  name: string;
  districts: string[];
  not_covered: string[];
}
export const ROUTES: Route[] = routesData.routes;

export interface WatchRequest {
  email: string;
  districts: string[];
  route: Route | null;
  device: string;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

export function parseWatch(body: unknown): WatchRequest {
  const b = (body ?? {}) as Record<string, unknown>;
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email)) throw new InputError('Enter a valid email address.');

  const device = typeof b.device === 'string' ? b.device : '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) throw new InputError('device must be the id the app makes.');

  if (typeof b.route === 'string' && b.route) {
    const route = ROUTES.find((r) => r.id === b.route);
    if (!route) throw new InputError(`Unknown route. Known routes: ${ROUTES.map((r) => r.id).join(', ')}.`);
    return { email, districts: route.districts, route, device };
  }
  const district = typeof b.district === 'string' ? b.district.trim().toLowerCase() : '';
  if (!findDistrict(district)) throw new InputError('Give a known district or route.');
  return { email, districts: [district], route: null, device };
}

/** A new subscription id and the secret key for its "stop alerts" link. */
export function newWatchIds() {
  return { id: randomUUID(), key: randomBytes(18).toString('base64url') };
}

/** apiBase is the API's own address, taken from the sign-up request and stored with the watch
 *  (the template can't pass it in: the API depends on this function, so that would be a cycle). */
export const unsubscribeUrl = (apiBase: string, id: string, key: string) =>
  `${apiBase}/api/watch/${id}/off?k=${encodeURIComponent(key)}`;

export type Verdict = 'open' | 'caution' | 'closed' | 'unknown';

/**
 * Decide whether a district's verdict changed since the checker last looked.
 *  - "unknown" means a data source failed, not that the road changed: no alert,
 *    and the last known verdict is kept so nothing fires when the data returns.
 *  - The first verdict ever seen is stored without an alert.
 */
export function verdictChange(previous: string | null, current: Verdict): { alert: boolean; save: boolean } {
  if (current === 'unknown') return { alert: false, save: false };
  if (previous === null) return { alert: false, save: true };
  if (previous === current) return { alert: false, save: false };
  return { alert: true, save: true };
}

const WORD: Record<Verdict, string> = { open: 'OPEN', caution: 'CAUTION', closed: 'CLOSED', unknown: 'UNKNOWN' };

export interface ChangeInfo {
  district: string; // display name
  from: Verdict;
  to: Verdict;
  headline: string;
  demo: boolean;
}

export function alertMessage(change: ChangeInfo, route: string | null, appUrl: string, unsubscribeUrl: string) {
  const where = route ? `${change.district} (on your route ${route})` : change.district;
  const lines = [
    `SnowHelp: the road verdict for ${where} changed from ${WORD[change.from]} to ${WORD[change.to]}.`,
    '',
    change.headline,
    ...(change.demo ? ['', 'Note: the road status for this district is DEMO DATA (a hand-entered scenario), not an official report.'] : []),
    '',
    `Details: ${appUrl}`,
    '',
    'SnowHelp is not an emergency service. Follow police and district administration instructions. In an emergency call 112.',
    '',
    `Stop these alerts: ${unsubscribeUrl}`,
  ];
  return { subject: `SnowHelp: ${change.district} is now ${WORD[change.to]}`, body: lines.join('\n') };
}

export function welcomeMessage(what: string, appUrl: string, unsubscribeUrl: string) {
  return {
    subject: `SnowHelp alerts on for ${what}`,
    body: [
      `You will get an email from SnowHelp when the road verdict for ${what} changes.`,
      '',
      'If you did not ask for this, use the link below and nothing more will be sent.',
      '',
      `App: ${appUrl}`,
      `Stop these alerts: ${unsubscribeUrl}`,
    ].join('\n'),
  };
}
