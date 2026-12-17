import { describe, expect, it, vi } from 'vitest';
import { mapsLink, parseRelay, relayDataFromHash, relayUrl, type DistressPayload } from './distress';

describe('map link in the SMS and QR', () => {
  it('is a full https Google Maps link that pins the exact spot', () => {
    const url = mapsLink(32.2396, 77.1887);
    expect(url).toBe('https://www.google.com/maps/search/?api=1&query=32.2396%2C77.1887');
    expect(new URL(url).searchParams.get('query')).toBe('32.2396,77.1887');
  });
});

describe('one SOS QR', () => {
  vi.stubGlobal('location', { origin: 'https://snowhelp.example' });
  const p = {
    id: 'abc', sent_at: '2026-12-17T16:00:00Z', name: 'Priyanshu Raj', location: { lat: 24.00288, lon: 85.34253, accuracy_m: 143, at: '2026-12-17T16:00:00Z' },
    spot: 'fiber.onlooker.modular', people: 2, injuries: ['none'], fuel: 'unknown', note: '', contacts: [],
  } as unknown as DistressPayload;
  it('starts with words a scanner shows even when the page cannot open', () => {
    const url = relayUrl(p);
    expect(url).toContain('#sos=HELP_Priyanshu-Raj_STRANDED_GPS-24.00288,85.34253_2-people_no-injuries_call-112&d=');
  });
  it('carries the full SOS for the page, and still reads old links', () => {
    const hash = new URL(relayUrl(p)).hash;
    const data = relayDataFromHash(hash)!;
    expect(parseRelay(data)?.location?.lat).toBe(24.00288);
    expect(relayDataFromHash(`#relay=${data}`)).toBe(data);
    expect(relayDataFromHash('#track=x')).toBeNull();
  });
});
