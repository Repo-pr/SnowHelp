import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseWarningCap, parseWarningLinks, warningsFor } from '../src/sources/sachetWarnings';
import { findDistrict } from '../src/lib/districts';
import { buildStatus } from '../src/lib/status';

const feed = readFileSync(join(__dirname, 'fixtures/sachet-feed.html'), 'utf8');

// Test-only CAP shaped like SACHET's (same envelope as the real avalanche fixture), not real data.
const cap = (o: { category?: string; event?: string; status?: string; msgType?: string; area?: string; expires?: string; hindiFirst?: boolean } = {}) => {
  const en = `<cap:info><cap:language>en-IN</cap:language><cap:category>${o.category ?? 'Met'}</cap:category><cap:event>${o.event ?? 'Snowfall'}</cap:event>
<cap:severity>Moderate</cap:severity><cap:effective>2026-12-19T08:30:00+05:30</cap:effective><cap:expires>${o.expires ?? '2026-12-20T08:30:00+05:30'}</cap:expires>
<cap:senderName>India Meteorological Department</cap:senderName><cap:headline>Moderate snowfall likely at isolated places in Lahul and Spiti &amp; Kinnaur</cap:headline>
<cap:area><cap:areaDesc>${o.area ?? 'Lahul and Spiti, Kinnaur districts of Himachal Pradesh'}</cap:areaDesc></cap:area></cap:info>`;
  const hi = `<cap:info><cap:language>hi-IN</cap:language><cap:category>Met</cap:category><cap:event>हिमपात</cap:event><cap:expires>2026-12-20T08:30:00+05:30</cap:expires><cap:headline>हिमपात</cap:headline><cap:area><cap:areaDesc>लाहौल</cap:areaDesc></cap:area></cap:info>`;
  return `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2"><cap:identifier>IN-TEST-1</cap:identifier><cap:sender>IMD-Shimla</cap:sender>
<cap:sent>2026-12-19T08:00:00+05:30</cap:sent><cap:status>${o.status ?? 'Actual'}</cap:status><cap:msgType>${o.msgType ?? 'Alert'}</cap:msgType>
${o.hindiFirst ? hi + en : en + hi}</cap:alert>`;
};

describe('SACHET weather warnings', () => {
  it('feed: keeps weather links, skips avalanche and forest fire', () => {
    const links = parseWarningLinks(feed);
    expect(links.length).toBeGreaterThan(3);
    expect(links.some((l) => /avalanche|forest fire/i.test(l.title))).toBe(false);
    expect(links.some((l) => /Dense Fog/.test(l.title))).toBe(true);
  });

  it('reads the English block of a Met alert, with its own sender name', () => {
    const w = parseWarningCap(cap({ hindiFirst: true }), 'u')!;
    expect(w).toMatchObject({ event: 'Snowfall', severity: 'Moderate', sender: 'India Meteorological Department', id: 'IN-TEST-1' });
    expect(w.headline).toContain('Spiti & Kinnaur'); // entities decoded
    expect(w.headline).not.toContain('&amp;');
  });

  it('rejects avalanche, non-weather, test and cancelled alerts', () => {
    expect(parseWarningCap(cap({ event: 'Avalanche' }), 'u')).toBeNull();
    expect(parseWarningCap(cap({ category: 'Fire', event: 'Forest Fire' }), 'u')).toBeNull();
    expect(parseWarningCap(cap({ status: 'Exercise' }), 'u')).toBeNull();
    expect(parseWarningCap(cap({ msgType: 'Cancel' }), 'u')).toBeNull();
  });

  it('matches districts by their alert names and drops expired ones', () => {
    const lahaul = findDistrict('lahaul-spiti')!;
    const shimla = findDistrict('shimla')!;
    const live = parseWarningCap(cap(), 'u')!;
    const old = parseWarningCap(cap({ event: 'Cold Wave', expires: '2026-12-18T08:30:00+05:30' }), 'u')!;
    expect(warningsFor([live, old], lahaul, '2026-12-19T12:00:00+05:30').map((w) => w.event)).toEqual(['Snowfall']);
    expect(warningsFor([live], shimla, '2026-12-19T12:00:00+05:30')).toEqual([]);
  });

  it('status carries weather_warnings, or null before the first read', () => {
    const d = findDistrict('lahaul-spiti')!;
    const now = new Date('2026-12-19T06:30:00Z');
    const empty = buildStatus(d, '2026-12-19', { avalanche: [], roads: [], forecast: null }, now);
    expect(empty.weather_warnings).toBeNull();
    const w = parseWarningCap(cap(), 'u')!;
    const s = buildStatus(d, '2026-12-19', { avalanche: [], roads: [], forecast: null, warnings: { fetched_at: '2026-12-19T11:00:00+05:30', source: 'x', items: [w] } }, now);
    expect(s.weather_warnings?.items).toHaveLength(1);
    expect(s.verdict).toBe(empty.verdict); // warnings never change the verdict
  });
});

import { cancelledIds, mergeWarnings } from '../src/sources/sachetWarnings';
import { alertCovers } from '../src/sources/sachetAvalanche';

describe('SACHET weather warnings: robustness', () => {
  const base = parseWarningCap(cap(), 'u')!;
  const w = (id: string, expires: string) => ({ ...base, id, expires });
  const now = '2026-12-19T12:00:00+05:30';

  it('reads which alerts a Cancel withdraws', () => {
    const xml = cap({ msgType: 'Cancel' }).replace('<cap:msgType>', '<cap:references>IMD-Shimla,IN-OLD-7,2026-12-19T07:00:00+05:30 X,IN-OLD-8,2026-12-19T07:05:00+05:30</cap:references><cap:msgType>');
    expect(cancelledIds(xml)).toEqual(['IN-OLD-7', 'IN-OLD-8']);
    expect(cancelledIds(cap())).toEqual([]);
  });

  it('keeps warnings still in force that dropped off the feed, unless cancelled or expired', () => {
    const fresh = [w('A', '2026-12-20T00:00:00+05:30')];
    const previous = [w('A', '2026-12-20T00:00:00+05:30'), w('B', '2026-12-20T00:00:00+05:30'), w('C', '2026-12-19T10:00:00+05:30'), w('D', '2026-12-20T00:00:00+05:30')];
    expect(mergeWarnings(fresh, previous, new Set(['D']), now).map((x) => x.id)).toEqual(['A', 'B']);
  });

  it('matches Hindi district names as whole words only', () => {
    const leh = findDistrict('leh')!;
    expect(alertCovers({ areaDesc: 'लेह, कारगिल' }, leh)).toBe(true);
    expect(alertCovers({ areaDesc: 'लेहरा गाँव' }, leh)).toBe(false);
    expect(alertCovers({ areaDesc: 'अगले 3 घंटों में उत्तरकाशी और चमोली में' }, findDistrict('chamoli')!)).toBe(true);
  });
});
