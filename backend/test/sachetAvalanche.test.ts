import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  alertCovers,
  levelFromText,
  parseCap,
  parseFeedLinks,
  readingsFromAlerts,
} from '../src/sources/sachetAvalanche';
import { DISTRICTS, findDistrict } from '../src/lib/districts';
import { pickAvalanche } from '../src/lib/select';

// Real CAP alerts and feed page captured from sachet.ndma.gov.in on 17 Dec 2026.
const fx = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
const ganderbalXml = fx('sachet-cap-ganderbal.xml');
const lahaulXml = fx('sachet-cap-lahaul.xml');

describe('parseFeedLinks', () => {
  it('keeps only avalanche alerts', () => {
    const links = parseFeedLinks(fx('sachet-feed.html'));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((l) => /avalanche/i.test(l.title))).toBe(true);
    expect(links[0].url).toMatch(/FetchXMLFile\?identifier=\d+$/);
  });
});

describe('parseCap', () => {
  it('reads a DGRE alert relayed by a state SDMA (Ganderbal, medium = level 3)', () => {
    const a = parseCap(ganderbalXml, 'u')!;
    expect(a.level).toBe(3);
    expect(a.above_m).toBe(2600);
    expect(a.effective).toBe('2026-12-17T17:30:00+05:30');
    expect(a.expires).toBe('2026-12-18T17:30:00+05:30');
    expect(a.areaDesc).toContain('Ganderbal');
  });

  it('reads a multi-district alert with no altitude (Lahul and Spiti, low = level 2)', () => {
    const a = parseCap(lahaulXml, 'u')!;
    expect(a.level).toBe(2);
    expect(a.above_m).toBeNull();
    expect(alertCovers(a, findDistrict('lahaul-spiti')!)).toBe(true);
    expect(alertCovers(a, findDistrict('shimla')!)).toBe(false);
  });

  it('ignores alerts that do not come from DGRE', () => {
    const other = ganderbalXml.replace(/DGRE-Chandigarh/g, 'Some-Other-Agency').replace('Jammu-and-Kashmir-SDMA', 'X');
    expect(parseCap(other, 'u')).toBeNull();
  });

  it('ignores cancelled or non-avalanche alerts', () => {
    expect(parseCap(ganderbalXml.replace('<cap:msgType>Update', '<cap:msgType>Cancel'), 'u')).toBeNull();
    expect(parseCap(ganderbalXml.replace('<cap:event>Avalanche', '<cap:event>Flood'), 'u')).toBeNull();
  });
});

describe('levelFromText', () => {
  it('maps DGRE danger words to levels', () => {
    expect(levelFromText('Avalanche with low danger level', null)).toBe(2);
    expect(levelFromText('Avalanche with medium danger level', null)).toBe(3);
    expect(levelFromText('Avalanche with high danger level', null)).toBe(4);
    expect(levelFromText('Avalanche with very high danger level', null)).toBe(5);
    expect(levelFromText('Avalanche likely', 'Severe')).toBe(4);
    expect(levelFromText('Avalanche likely', null)).toBeNull();
  });
});

describe('readingsFromAlerts', () => {
  const alerts = [parseCap(ganderbalXml, 'g')!, parseCap(lahaulXml, 'l')!];

  it('stores stated levels, and level 1 (marked inferred) only where the same state has alerts in force', () => {
    const recs = readingsFromAlerts(alerts, DISTRICTS, '2026-12-17T18:00:00+05:30');
    const by = Object.fromEntries(recs.map((r) => [r.slug, r.reading]));
    expect(by['ganderbal']).toMatchObject({ danger_level: 3, level: 'orange', above_m: 2600 });
    expect(by['ganderbal'].inferred).toBeUndefined();
    expect(by['lahaul-spiti']).toMatchObject({ danger_level: 2, level: 'yellow' });
    // Himachal has a DGRE alert in force -> Shimla (no alert) is level 1, inferred
    expect(by['shimla']).toMatchObject({ danger_level: 1, level: 'green', inferred: true });
    expect(by['shimla'].valid_until).toBe('2026-12-18T17:30:00+05:30');
    // No Uttarakhand or Ladakh alert in this set -> no record at all (stays unknown)
    for (const slug of ['uttarkashi', 'chamoli', 'leh']) expect(by[slug]).toBeUndefined();
  });

  it('sameState matches CAP area text to our state names', async () => {
    const { sameState } = await import('../src/sources/sachetAvalanche');
    expect(sameState('Ganderbal district of Jammu and Kashmir', 'Jammu & Kashmir')).toBe(true);
    expect(sameState('Leh Ladakh district of Ladakh', 'Ladakh')).toBe(true);
    expect(sameState('Chamoli,Pithoragarh districts of Uttarakhand', 'Himachal Pradesh')).toBe(false);
  });

  it('infers nothing when no DGRE alert is in force yet (no proof the feed is current)', () => {
    const recs = readingsFromAlerts(alerts, DISTRICTS, '2026-12-17T16:00:00+05:30');
    expect(recs.some((r) => r.reading.inferred)).toBe(false);
    expect(recs.map((r) => r.slug).sort()).toEqual(['ganderbal', 'lahaul-spiti']); // future alerts still stored
  });

  it('drops expired alerts', () => {
    expect(readingsFromAlerts(alerts, DISTRICTS, '2026-12-19T12:00:00+05:30')).toEqual([]);
  });
});

describe('pickAvalanche with inferred readings', () => {
  it('prefers a stated level over an inferred level 1', () => {
    const base = { source: 's', bulletin_id: 'b', url: 'u', above_m: null,
      issued_at: '2026-12-17T17:00:00+05:30', valid_until: '2026-12-18T17:00:00+05:30' };
    const stated = { ...base, level: 'yellow' as const, danger_level: 2 as const };
    const inferred = { ...base, level: 'green' as const, danger_level: 1 as const, inferred: true,
      issued_at: '2026-12-17T17:30:00+05:30' };
    expect(pickAvalanche([inferred, stated], '2026-12-17T20:00:00+05:30')).toBe(stated);
  });
});

describe('pickAvalanche across days', () => {
  it('a newer day\'s level 1 replaces an older day\'s level 2', () => {
    const base = { source: 's', bulletin_id: 'b', url: 'u', above_m: null };
    const old = { ...base, level: 'yellow' as const, danger_level: 2 as const, issued_at: '2026-12-19T17:30:00+05:30', valid_until: '2026-12-21T17:30:00+05:30' };
    const fresh = { ...base, level: 'green' as const, danger_level: 1 as const, inferred: true, issued_at: '2026-12-20T17:30:00+05:30', valid_until: '2026-12-21T17:30:00+05:30' };
    expect(pickAvalanche([old, fresh], '2026-12-20T18:00:00+05:30')).toBe(fresh);
  });
});
