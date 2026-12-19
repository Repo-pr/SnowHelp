import type { District } from './types';
import { SACHET_FEED, alertCovers } from './sachetAvalanche';

/**
 * Official weather warnings (snowfall, cold wave, fog, thunderstorm…) from NDMA SACHET.
 *
 * Why SACHET and not IMD's own API: IMD's API only answers servers whose fixed IP it
 * has approved, and our Lambda has no fixed IP. IMD and the state disaster authorities
 * also publish their district warnings as CAP 1.2 alerts on SACHET, which is public
 * and reachable from AWS Sydney. We show each warning with the sender SACHET names,
 * so nothing is attributed to IMD unless the alert itself says so.
 *
 * Avalanche alerts are handled separately (sachetAvalanche.ts) and skipped here.
 */

export const WARNINGS_SOURCE = 'NDMA SACHET (CAP alerts from IMD and state disaster authorities)';
const UA = { 'user-agent': 'SnowHelp/0.1 (winter road-safety hackathon project)' };

export interface WeatherWarning {
  id: string;
  event: string;
  headline: string;
  severity: string | null; // CAP: Minor | Moderate | Severe | Extreme | Unknown
  sender: string; // senderName if given, else sender
  effective: string;
  expires: string;
  area: string;
  url: string;
}

export interface WarningsRecord {
  fetched_at: string;
  source: string;
  items: WeatherWarning[];
}

/** Pure: feed page -> CAP links that may be weather warnings (not avalanche, not forest fire) */
export function parseWarningLinks(html: string): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const re = /<a href="([^"]*FetchXMLFile\?identifier=\d+)">([^<]*)<\/a>/g;
  for (const m of html.matchAll(re)) {
    if (/avalanche|forest fire/i.test(m[2])) continue;
    out.push({ url: m[1].replace(/&amp;/g, '&'), title: m[2].trim() });
  }
  return out;
}

const tagIn = (xml: string, name: string): string | null => {
  const m = xml.match(new RegExp(`<cap:${name}>([\\s\\S]*?)</cap:${name}>`));
  return m ? decode(m[1].trim()) : null;
};
const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Pure: identifiers that a CAP Cancel message withdraws (CAP references are "sender,identifier,sent" triples) */
export function cancelledIds(xml: string): string[] {
  if (!/cancel/i.test(tagIn(xml, 'msgType') ?? '')) return [];
  const refs = tagIn(xml, 'references') ?? '';
  return refs.split(/\s+/).map((r) => r.split(',')[1]).filter((x): x is string => !!x);
}

/**
 * Pure: carry forward warnings from the last read that are still in force but have dropped off
 * the feed (it only lists the latest alerts), unless SACHET has cancelled them. New copies win.
 */
export function mergeWarnings(fresh: WeatherWarning[], previous: WeatherWarning[], cancelled: Set<string>, nowIso: string): WeatherWarning[] {
  const now = Date.parse(nowIso);
  const seen = new Set(fresh.map((w) => w.id));
  const kept = previous.filter((w) => !seen.has(w.id) && !cancelled.has(w.id) && Date.parse(w.expires) > now);
  return [...fresh.filter((w) => !cancelled.has(w.id)), ...kept];
}

/** Pure: one CAP XML -> weather warning, or null if it isn't a live, actual, meteorological alert */
export function parseWarningCap(xml: string, url: string): WeatherWarning | null {
  if ((tagIn(xml, 'status') ?? '') !== 'Actual') return null;
  if (/cancel/i.test(tagIn(xml, 'msgType') ?? '')) return null;
  const infos = [...xml.matchAll(/<cap:info>([\s\S]*?)<\/cap:info>/g)].map((m) => m[1]);
  if (!infos.length) return null;
  // Prefer the English block when the alert carries several languages
  const info = infos.find((i) => /^en/i.test(tagIn(i, 'language') ?? '')) ?? infos[0];
  if (!/^met$/i.test(tagIn(info, 'category') ?? '')) return null;
  const event = tagIn(info, 'event') ?? '';
  if (!event || /avalanche/i.test(event)) return null;

  const id = tagIn(xml, 'identifier');
  const sent = tagIn(xml, 'sent');
  const effective = tagIn(info, 'effective') ?? tagIn(info, 'onset') ?? sent;
  const expires = tagIn(info, 'expires');
  const areas = [...info.matchAll(/<cap:areaDesc>([\s\S]*?)<\/cap:areaDesc>/g)].map((m) => decode(m[1].trim()));
  if (!id || !effective || !expires || !areas.length) return null;

  return {
    id,
    event: clip(event, 60),
    headline: clip(tagIn(info, 'headline') ?? tagIn(info, 'description') ?? event, 280),
    severity: tagIn(info, 'severity'),
    sender: clip(tagIn(info, 'senderName') ?? tagIn(xml, 'sender') ?? 'unknown sender', 80),
    effective,
    expires,
    area: clip(areas.join('; '), 300),
    url,
  };
}

/**
 * Pure: all warnings -> the ones for this district that have not expired.
 * One per event (the latest to start), soonest-ending first.
 */
export function warningsFor(all: WeatherWarning[], district: District, nowIso: string): WeatherWarning[] {
  const now = Date.parse(nowIso);
  const mine = all.filter((w) => Date.parse(w.expires) > now && alertCovers({ areaDesc: w.area }, district));
  const byEvent = new Map<string, WeatherWarning>();
  for (const w of mine) {
    const k = w.event.toLowerCase();
    const cur = byEvent.get(k);
    if (!cur || Date.parse(w.effective) > Date.parse(cur.effective)) byEvent.set(k, w);
  }
  return [...byEvent.values()].sort((a, b) => Date.parse(a.expires) - Date.parse(b.expires));
}

/**
 * Network: read the feed and the CAP file of each candidate alert, 8 at a time (at most `max`).
 * Throws when most files could not be read, so a bad hour never overwrites good data with "none".
 */
export async function fetchWarnings(max = 60): Promise<{ items: WeatherWarning[]; cancelled: Set<string> }> {
  const feed = await fetch(SACHET_FEED, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!feed.ok) throw new Error(`SACHET feed HTTP ${feed.status}`);
  const links = parseWarningLinks(await feed.text()).slice(0, max);
  const items: WeatherWarning[] = [];
  const cancelled = new Set<string>();
  let failed = 0;
  for (let i = 0; i < links.length; i += 8) {
    const batch = await Promise.all(
      links.slice(i, i + 8).map(async ({ url }) => {
        try {
          const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) });
          if (!res.ok) { failed++; return null; }
          const xml = await res.text();
          for (const id of cancelledIds(xml)) cancelled.add(id);
          return parseWarningCap(xml, url);
        } catch {
          failed++;
          return null;
        }
      }),
    );
    for (const w of batch) if (w) items.push(w);
  }
  if (links.length > 0 && failed > links.length / 2) throw new Error(`could not read ${failed} of ${links.length} SACHET alerts`);
  return { items, cancelled };
}
