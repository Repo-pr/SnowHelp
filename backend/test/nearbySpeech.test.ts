import { describe, expect, it } from 'vitest';
import { CATEGORIES, toPlaces } from '../src/sources/nearby';
import { GUIDE_IDS, guideText, verdictText } from '../src/lib/speech';
import { buildStatus } from '../src/lib/status';
import { findDistrict } from '../src/lib/districts';

describe('nearest help (Amazon Location Places)', () => {
  it('maps SearchNearby results: lon/lat order, km, phone, nearest first', () => {
    const items = [
      { PlaceId: 'b', PlaceType: 'PointOfInterest', Title: 'Far Hospital', Position: [77.2, 32.6], Distance: 12_345 },
      { PlaceId: 'a', PlaceType: 'PointOfInterest', Title: 'Keylong Hospital', Position: [77.0321, 32.5717], Distance: 410, Address: { Label: 'Keylong, Himachal Pradesh' }, Contacts: { Phones: [{ Value: '+91 1900 222222' }] } },
      { PlaceId: 'c', PlaceType: 'PointOfInterest', Position: [77, 32], Distance: 1 }, // no name: dropped
    ] as never;
    const p = toPlaces(items, 'hospital');
    expect(p.map((x) => x.name)).toEqual(['Keylong Hospital', 'Far Hospital']);
    expect(p[0]).toMatchObject({ lat: 32.5717, lon: 77.0321, distance_km: 0.4, phone: '+91 1900 222222', address: 'Keylong, Himachal Pradesh' });
    expect(p[1]).toMatchObject({ distance_km: 12.3, phone: null, address: null });
  });
  it('asks for the documented category IDs', () => {
    expect(CATEGORIES.hospital).toContain('hospital');
    expect(CATEGORIES.police).toEqual(['police_station']);
    expect(CATEGORIES.fuel).toContain('petrol-gasoline_station');
  });
  it('status carries nearby, or null before the first fetch', () => {
    const d = findDistrict('leh')!;
    expect(buildStatus(d, '2026-12-19', { avalanche: [], roads: [], forecast: null }).nearby).toBeNull();
  });
});

describe('read aloud texts (Amazon Polly)', () => {
  it('reads only known guide topics, in either language, ending with 112', () => {
    expect(GUIDE_IDS.length).toBeGreaterThan(2);
    const en = guideText(GUIDE_IDS[0], 'en')!;
    const hi = guideText(GUIDE_IDS[0], 'hi')!;
    expect(en).toMatch(/call 112\.$/);
    expect(hi).toContain('112');
    expect(hi).toMatch(/[\u0900-\u097F]/); // Devanagari
    expect(en.length).toBeLessThan(3000);
    expect(guideText('anything else', 'en')).toBeNull();
  });
  it('speaks the verdict, and says when roads are demo data', () => {
    expect(verdictText('Lahaul-Spiti', 'closed', 'Rohtang Pass closed', true, 'en')).toBe(
      'Lahaul-Spiti. Danger. Rohtang Pass closed. There is no official road report: ask the local police before you go. In an emergency, call 112.',
    );
    const hi = verdictText('Lahaul-Spiti', 'closed', 'x', true, 'hi');
    expect(hi).toContain('खतरा');
    expect(hi).toContain('डेमो');
  });
  it('words caution by the avalanche level, like the app', () => {
    expect(verdictText('Ganderbal', 'caution', 'x', false, 'en', 3)).toContain('Ganderbal. High risk.');
    expect(verdictText('Shimla', 'caution', 'x', false, 'en', 1)).toContain('Shimla. Low risk.');
  });
});
