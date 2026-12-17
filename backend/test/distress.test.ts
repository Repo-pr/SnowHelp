import { describe, expect, it } from 'vitest';
import { distressMessage, distressStatus, parseDistress } from '../src/lib/distress';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const ID = '3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b';
const base = {
  id: ID, sent_at: '2026-12-17T11:58:00Z', name: 'Priya',
  location: { lat: 32.24321234, lon: 77.18921234, accuracy_m: 12.4, at: '2026-12-17T11:57:30Z' },
  spot: 'abacus.zoom.yo-yo', people: 3, injuries: ['hypothermia'], fuel: 'quarter', note: 'Stuck below Rohtang',
  contacts: ['Friend@Example.com', 'friend@example.com'],
};

describe('parseDistress', () => {
  it('accepts a full message and normalises it', () => {
    const d = parseDistress(base, NOW);
    expect(d.id).toBe(ID);
    expect(d.location).toEqual({ lat: 32.24321, lon: 77.18921, accuracy_m: 12, at: '2026-12-17T11:57:30.000Z' });
    expect(d.contacts).toEqual(['friend@example.com']);
    expect(d.people).toBe(3);
    expect(d.expires_at).toBe(NOW / 1000 + 365 * 86_400);
  });
  it('works with only an id and a time (one tap, no GPS)', () => {
    const d = parseDistress({ id: ID, sent_at: '2026-12-17T11:59:00Z' }, NOW);
    expect(d).toMatchObject({ location: null, spot: null, people: 1, injuries: [], fuel: 'unknown', contacts: [] });
  });
  it('accepts a message queued offline for up to 7 days', () => {
    expect(() => parseDistress({ ...base, sent_at: '2026-12-11T12:00:00Z' }, NOW)).not.toThrow();
    expect(() => parseDistress({ ...base, sent_at: '2026-12-09T12:00:00Z' }, NOW)).toThrow(/out of range/);
  });
  it('rejects bad input', () => {
    expect(() => parseDistress({ ...base, id: 'abc' }, NOW)).toThrow(/UUID/);
    expect(() => parseDistress({ ...base, people: 0 }, NOW)).toThrow(/people/);
    expect(() => parseDistress({ ...base, injuries: ['zombie'] }, NOW)).toThrow(/injury/);
    expect(() => parseDistress({ ...base, fuel: 'lots' }, NOW)).toThrow(/fuel/);
    expect(() => parseDistress({ ...base, spot: 'two.words' }, NOW)).toThrow(/three words/);
    expect(() => parseDistress({ ...base, contacts: ['not-an-email'] }, NOW)).toThrow(/valid email/);
    expect(() => parseDistress({ ...base, location: { lat: 99, lon: 0 } }, NOW)).toThrow(/lat/);
  });
});

describe('distress email', () => {
  it('has location, map link, spot words, people, injuries, fuel and 112 advice', () => {
    const { subject, body } = distressMessage(parseDistress(base, NOW));
    expect(subject).toBe('SnowHelp SOS: Priya is stranded');
    for (const s of ['32.24321, 77.18921', 'within about 12 m', 'https://www.google.com/maps/search/', 'abacus.zoom.yo-yo',
      'People: 3', 'hypothermia signs', 'quarter tank', 'Stuck below Rohtang', 'Call 112']) expect(body).toContain(s);
  });
  it('says when it was relayed by a passer-by, and when there is no GPS', () => {
    const { body } = distressMessage(parseDistress({ id: ID, sent_at: base.sent_at, relayed: true }, NOW));
    expect(body).toContain('passer-by');
    expect(body).toContain('not available');
  });
  it('status view has no personal data', () => {
    const s = JSON.stringify(distressStatus(parseDistress(base, NOW)));
    expect(s).not.toContain('Priya');
    expect(s).not.toContain('32.24');
  });
});
