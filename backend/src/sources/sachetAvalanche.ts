import type { AvalancheReading, DangerLevel, District } from './types';
import { DANGER_COLORS } from './types';

/**
 * DGRE avalanche alerts via NDMA SACHET (India's official CAP alert system).
 *
 * Why: drdo.gov.in refuses connections from outside India, and our AWS account
 * can only run in Sydney. DGRE also pushes every avalanche warning (level 2+)
 * into SACHET as a CAP 1.2 alert, district by district, and SACHET publishes a
 * public feed. So the hourly Lambda can read the same official warnings
 * automatically, with no laptop involved.
 *
 * Only alerts that name DGRE (sender or references) and event "Avalanche" are used.
 * DGRE only sends alerts for danger level 2 (yellow) and above. For a covered
 * district with no alert in force, we store an *inferred* level 1, clearly
 * marked, and only when DGRE alerts for the SAME STATE are in force right now
 * (proof that state's warnings for this period reached SACHET). Otherwise the
 * avalanche part stays unknown.
 */

export const SACHET_FEED = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml';
const SOURCE = 'DGRE avalanche alert via NDMA SACHET';
const UA = { 'user-agent': 'SnowHelp/0.1 (winter road-safety hackathon project)' };

export interface CapAvalancheAlert {
  identifier: string;
  url: string;
  sent: string;
  effective: string;
  expires: string;
  level: DangerLevel;
  above_m: number | null;
  areaDesc: string;
  headline: string;
}

/** Pure: feed page -> links to avalanche CAP alerts (title + URL) */
export function parseFeedLinks(html: string): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const re = /<a href="([^"]*FetchXMLFile\?identifier=\d+)">([^<]*)<\/a>/g;
  for (const m of html.matchAll(re)) {
    if (/avalanche/i.test(m[2])) out.push({ url: m[1].replace(/&amp;/g, '&'), title: m[2].trim() });
  }
  return out;
}

const tag = (xml: string, name: string): string | null => {
  const m = xml.match(new RegExp(`<cap:${name}>([\\s\\S]*?)</cap:${name}>`));
  return m ? m[1].trim() : null;
};

/** Danger words DGRE uses in SACHET headlines -> DGRE danger level */
export function levelFromText(headline: string, severity: string | null): DangerLevel | null {
  const h = headline.toLowerCase();
  if (/very high danger/.test(h)) return 5;
  if (/high danger/.test(h)) return 4;
  if (/(medium|moderate) danger/.test(h)) return 3;
  if (/low danger/.test(h)) return 2;
  // Fall back to CAP severity only if the headline has no danger word
  const bySeverity: Record<string, DangerLevel> = { Minor: 2, Moderate: 3, Severe: 4, Extreme: 5 };
  return severity ? (bySeverity[severity] ?? null) : null;
}

/** Pure: one CAP XML -> alert, or null if it isn't a usable DGRE avalanche alert */
export function parseCap(xml: string, url: string): CapAvalancheAlert | null {
  const sender = tag(xml, 'sender') ?? '';
  const refs = tag(xml, 'references') ?? '';
  if (!/DGRE/i.test(sender) && !/DGRE/i.test(refs)) return null;
  if (!/^avalanche$/i.test(tag(xml, 'event') ?? '')) return null;
  if ((tag(xml, 'status') ?? '') !== 'Actual') return null;
  if (/cancel/i.test(tag(xml, 'msgType') ?? '')) return null;

  const identifier = tag(xml, 'identifier');
  const sent = tag(xml, 'sent');
  const effective = tag(xml, 'effective') ?? sent;
  const expires = tag(xml, 'expires');
  const headline = tag(xml, 'headline') ?? '';
  const areas = [...xml.matchAll(/<cap:areaDesc>([\s\S]*?)<\/cap:areaDesc>/g)].map((m) => m[1].trim());
  const level = levelFromText(headline, tag(xml, 'severity'));
  if (!identifier || !sent || !effective || !expires || !areas.length || !level) return null;

  const alt = Number(tag(xml, 'altitude'));
  const fromHeadline = headline.match(/above\s+(\d{3,4})\s*met/i);
  const above_m = alt > 0 ? alt : fromHeadline ? Number(fromHeadline[1]) : null;

  return { identifier, url, sent, effective, expires, level, above_m, areaDesc: areas.join('; '), headline };
}

/** Does this alert's area text name the district? Uses the district's alert_names (word match). */
export function alertCovers(alert: Pick<CapAvalancheAlert, 'areaDesc'>, district: District): boolean {
  const names = district.alert_names ?? [district.name];
  // Word edges count Latin and Devanagari letters, so Hindi names (e.g. लेह) don't match inside longer words
  return names.some((n) => new RegExp(`(^|[^A-Za-z\u0900-\u097F])${n.replace(/[-\s]+/g, '[-\\s]+')}([^A-Za-z\u0900-\u097F]|$)`, 'i').test(alert.areaDesc));
}

export interface SachetRecord {
  slug: string;
  key: string; // DynamoDB sort-key suffix
  reading: AvalancheReading;
}

const dateOf = (iso: string) => iso.slice(0, 10);

/** CAP areas end "... district(s) of <State>". Compare loosely ("&" = "and"). */
export function sameState(areaDesc: string, state: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');
  return norm(areaDesc).includes(norm(state));
}

/**
 * Pure: alerts -> per-district readings.
 * For each district and each effective date, the most recently *sent* alert wins
 * (SACHET carries updates). Expired alerts are dropped.
 */
export function readingsFromAlerts(alerts: CapAvalancheAlert[], districts: District[], nowIso: string): SachetRecord[] {
  const now = Date.parse(nowIso);
  const live = alerts.filter((a) => Date.parse(a.expires) > now);
  const out: SachetRecord[] = [];

  const inForceNow = live
    .filter((a) => Date.parse(a.effective) <= now)
    .sort((a, b) => Date.parse(b.sent) - Date.parse(a.sent));

  for (const d of districts.filter((d) => d.dgre_name)) {
    // Proof that this state's warnings for the current period reached SACHET:
    // at least one DGRE alert in force now for the same state. (On 16 Dec 2026
    // Uttarakhand relayed nothing although DGRE had Chamoli at level 2, so
    // "no alert" alone is NOT proof of level 1.)
    const cycle = inForceNow.find((a) => sameState(a.areaDesc, d.state));
    const mine = live.filter((a) => alertCovers(a, d));
    const byDate = new Map<string, CapAvalancheAlert>();
    for (const a of mine) {
      const k = dateOf(a.effective);
      const cur = byDate.get(k);
      if (!cur || Date.parse(a.sent) > Date.parse(cur.sent)) byDate.set(k, a);
    }
    for (const [k, a] of byDate) {
      out.push({
        slug: d.slug,
        key: `sachet#${k}`,
        reading: {
          level: DANGER_COLORS[a.level],
          danger_level: a.level,
          above_m: a.above_m,
          source: SOURCE,
          bulletin_id: a.identifier,
          issued_at: a.effective,
          valid_until: a.expires,
          url: a.url,
        },
      });
    }

    // No alert in force for this district right now, but DGRE alerts for the same state are:
    // DGRE only alerts at level 2+, so this district is at level 1. Marked as inferred.
    const coveredNow = mine.some((a) => Date.parse(a.effective) <= now);
    if (!coveredNow && cycle) {
      out.push({
        slug: d.slug,
        key: `sachet#${dateOf(cycle.effective)}`,
        reading: {
          level: 'green',
          danger_level: 1,
          above_m: null,
          source: 'NDMA SACHET: no DGRE avalanche alert in force for this district',
          bulletin_id: 'no alert',
          issued_at: cycle.effective,
          valid_until: cycle.expires,
          url: SACHET_FEED,
          inferred: true,
        },
      });
    }
  }
  return out;
}

/** Network: fetch the feed and every avalanche CAP alert in it (at most `max`). */
export async function fetchSachetAlerts(max = 150): Promise<CapAvalancheAlert[]> {
  const feed = await fetch(SACHET_FEED, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!feed.ok) throw new Error(`SACHET feed HTTP ${feed.status}`);
  const links = parseFeedLinks(await feed.text()).slice(0, max);
  const alerts = await Promise.all(
    links.map(async ({ url }) => {
      try {
        const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15_000) });
        return res.ok ? parseCap(await res.text(), url) : null;
      } catch {
        return null;
      }
    }),
  );
  return alerts.filter((a): a is CapAvalancheAlert => a !== null);
}
