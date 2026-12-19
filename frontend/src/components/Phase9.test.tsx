import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('../api', () => ({ API_URL: 'https://api.example.com' }));
import { NearbyHelp } from './NearbyHelp';
import { SpeakButton } from './SpeakButton';
import { speakUrl } from '../lib/voice';
import { kmBetween } from '../lib/geo';

const strip = (h: string) => h.replace(/<!-- -->/g, '');
const N = {
  fetched_at: '2026-12-19T22:00:00+05:30', source: 'Amazon Location Service Places (SearchNearby)', radius_km: 60, from: 'Keylong',
  places: [
    { kind: 'hospital' as const, name: 'Keylong Hospital', lat: 32.57, lon: 77.03, distance_km: 0.4, address: 'Keylong', phone: '+91 1900 222222' },
    { kind: 'fuel' as const, name: 'Tandi Petrol Pump', lat: 32.55, lon: 76.97, distance_km: 7.1, address: null, phone: null },
  ],
};

describe('Nearest help card', () => {
  it('lists places with a call button only where a number is known, and a map link', () => {
    const html = strip(renderToString(<NearbyHelp data={N} district="Lahaul-Spiti" />));
    expect(html).toContain('Keylong Hospital');
    expect(html).toContain('href="tel:+911900222222"');
    expect(html).toContain('Tandi Petrol Pump');
    expect(html.match(/tel:/g)).toHaveLength(1);
    expect(html).toContain('google.com/maps');
    expect(html).toContain('None found within 60 km of Keylong'); // police: honest gap
    expect(html).toContain('सबसे पास मदद');
  });
  it('says what to do when nothing is known yet', () => {
    expect(strip(renderToString(<NearbyHelp data={null} district={null} />))).toContain('Choose your district');
    expect(strip(renderToString(<NearbyHelp data={null} district="Leh" />))).toContain('Not looked up yet for Leh');
    expect(renderToString(<NearbyHelp data={undefined} district="Leh" />)).toBe('');
  });
});

describe('Read aloud', () => {
  it('builds only the two allowed kinds of voice URL', () => {
    expect(speakUrl({ what: 'guide', id: 'co', lang: 'hi' })).toBe('https://api.example.com/api/speak?what=guide&id=co&lang=hi');
    expect(speakUrl({ what: 'verdict', district: 'leh', lang: 'en' })).toBe('https://api.example.com/api/speak?what=verdict&district=leh&lang=en');
  });
  it('renders a labelled button', () => {
    expect(renderToString(<SpeakButton url="x" label="हिंदी में सुनें" lang="hi" />)).toContain('lang="hi"');
  });
  it('measures straight-line km', () => {
    expect(kmBetween({ lat: 32.5716, lon: 77.032 }, { lat: 34.1526, lon: 77.5771 })).toBeCloseTo(183, 0);
  });
});
