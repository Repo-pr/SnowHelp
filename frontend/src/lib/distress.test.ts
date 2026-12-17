import { describe, expect, it } from 'vitest';
import { mapsLink } from './distress';

describe('map link in the SMS and QR', () => {
  it('is a full https Google Maps link that pins the exact spot', () => {
    const url = mapsLink(32.2396, 77.1887);
    expect(url).toBe('https://www.google.com/maps/search/?api=1&query=32.2396%2C77.1887');
    expect(new URL(url).searchParams.get('query')).toBe('32.2396,77.1887');
  });
});
