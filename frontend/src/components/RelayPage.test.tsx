import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { RelayPage } from './RelayPage';
import { relayDataFromHash, relayUrl, type DistressPayload } from '../lib/distress';

describe('relay page (scanned SOS QR)', () => {
  vi.stubGlobal('location', { origin: 'https://snowhelp.example' });
  const p = {
    id: 'abc', sent_at: '2026-12-17T16:00:00Z', name: 'Priyanshu', location: { lat: 24.00288, lon: 85.34253, accuracy_m: 143, at: '2026-12-17T16:00:00Z' },
    spot: null, people: 1, injuries: ['none'], fuel: 'unknown', note: '', contacts: [],
  } as unknown as DistressPayload;
  it('shows the SOS before any internet, and says it is waiting to send', () => {
    const html = renderToString(<RelayPage data={relayDataFromHash(new URL(relayUrl(p)).hash)!} />);
    expect(html).toContain('Priyanshu');
    expect(html).toContain('No internet on this phone yet');
    expect(html).toContain('https://www.google.com/maps/search/?api=1&amp;query=24.00288%2C85.34253');
    expect(html).toContain('tel:112');
  });
});
