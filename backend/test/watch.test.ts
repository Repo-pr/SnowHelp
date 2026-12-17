import { describe, expect, it } from 'vitest';
import { DISTRICTS } from '../src/lib/districts';
import { ROUTES, alertMessage, parseWatch, verdictChange } from '../src/lib/watch';

const DEVICE = '0b9f3c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b';

describe('parseWatch', () => {
  it('takes a district', () => {
    expect(parseWatch({ email: ' Me@Example.com ', district: 'leh', device: DEVICE })).toMatchObject({
      email: 'me@example.com', districts: ['leh'], route: null,
    });
  });
  it('takes a route and expands it to its districts', () => {
    const w = parseWatch({ email: 'me@example.com', route: 'manali-leh', device: DEVICE });
    expect(w.districts).toEqual(['lahaul-spiti', 'leh']);
    expect(w.route?.name).toMatch(/Manali/);
  });
  it('rejects bad input', () => {
    expect(() => parseWatch({ email: 'nope', district: 'leh', device: DEVICE })).toThrow(/email/);
    expect(() => parseWatch({ email: 'me@example.com', district: 'goa', device: DEVICE })).toThrow(/district/);
    expect(() => parseWatch({ email: 'me@example.com', route: 'nowhere', device: DEVICE })).toThrow(/route/);
    expect(() => parseWatch({ email: 'me@example.com', district: 'leh' })).toThrow(/device/);
  });
  it('every route only names districts SnowHelp covers', () => {
    const known = new Set(DISTRICTS.map((d) => d.slug));
    for (const r of ROUTES) for (const d of r.districts) expect(known.has(d)).toBe(true);
  });
});

describe('verdictChange', () => {
  it('stores the first verdict without alerting', () => {
    expect(verdictChange(null, 'open')).toEqual({ alert: false, save: true });
  });
  it('alerts on a real change', () => {
    expect(verdictChange('open', 'closed')).toEqual({ alert: true, save: true });
    expect(verdictChange('closed', 'caution')).toEqual({ alert: true, save: true });
  });
  it('does nothing when unchanged', () => {
    expect(verdictChange('caution', 'caution')).toEqual({ alert: false, save: false });
  });
  it('ignores "unknown" (a data source failed) and keeps the last known verdict', () => {
    expect(verdictChange('open', 'unknown')).toEqual({ alert: false, save: false });
    // so when data comes back unchanged, nothing fires
    expect(verdictChange('open', 'open')).toEqual({ alert: false, save: false });
  });
});

describe('alertMessage', () => {
  const change = { district: 'Lahaul-Spiti', from: 'open' as const, to: 'closed' as const, headline: 'Atal Tunnel road closed.', demo: true };
  it('says what changed, labels demo data, and has a way to stop', () => {
    const m = alertMessage(change, 'Manali to Leh (Manali-Leh highway)', 'https://app', 'https://api/off');
    expect(m.subject).toBe('SnowHelp: Lahaul-Spiti is now CLOSED');
    expect(m.body).toContain('from OPEN to CLOSED');
    expect(m.body).toContain('on your route Manali to Leh');
    expect(m.body).toContain('DEMO DATA');
    expect(m.body).toContain('call 112');
    expect(m.body).toContain('Stop these alerts: https://api/off');
  });
  it('has no demo line for official data', () => {
    expect(alertMessage({ ...change, demo: false }, null, 'a', 'b').body).not.toContain('DEMO');
  });
});
