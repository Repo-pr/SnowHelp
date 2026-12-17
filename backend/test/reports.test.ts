import { describe, expect, it } from 'vitest';
import { MAX_TEXT, fingerprint, hourWindow, parseReport, publicReport, summarise } from '../src/lib/reports';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const DEVICE = '0b9f3c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b';
const ok = { district: 'lahaul-spiti', kind: 'snow', text: 'Fresh snow after Koksar', device: DEVICE };

describe('parseReport', () => {
  it('accepts a report and stores only a fingerprint of the device', () => {
    const r = parseReport(ok, NOW);
    expect(r).toMatchObject({ district: 'lahaul-spiti', kind: 'snow', text: 'Fresh snow after Koksar', at: '2026-12-17T12:00:00.000Z' });
    expect(r.device).toBe(fingerprint('device', DEVICE));
    expect(r.device).not.toContain(DEVICE);
    expect(r.expires_at).toBe(NOW / 1000 + 7 * 86_400);
  });
  it('allows no note except for "other"', () => {
    expect(parseReport({ ...ok, text: '' }, NOW).text).toBe('');
    expect(() => parseReport({ ...ok, kind: 'other', text: ' ' }, NOW)).toThrow(/Other/);
  });
  it('enforces the length limit', () => {
    expect(() => parseReport({ ...ok, text: 'a'.repeat(MAX_TEXT) }, NOW)).not.toThrow();
    expect(() => parseReport({ ...ok, text: 'a'.repeat(MAX_TEXT + 1) }, NOW)).toThrow(/140/);
  });
  it('rejects links and phone numbers', () => {
    expect(() => parseReport({ ...ok, text: 'see http://x.y' }, NOW)).toThrow(/links/);
    expect(() => parseReport({ ...ok, text: 'visit snowdeals.in now' }, NOW)).toThrow(/links/);
    expect(() => parseReport({ ...ok, text: 'call 98765 43210' }, NOW)).toThrow(/phone/);
    expect(() => parseReport({ ...ok, text: 'Stuck near km 32, 3 cars' }, NOW)).not.toThrow();
  });
  it('rejects bad input', () => {
    expect(() => parseReport({ ...ok, district: 'paris' }, NOW)).toThrow(/district/);
    expect(() => parseReport({ ...ok, kind: 'tsunami' }, NOW)).toThrow(/kind/);
    expect(() => parseReport({ ...ok, device: 'x' }, NOW)).toThrow(/device/);
  });
});

describe('summarise', () => {
  const at = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
  const r = (kind: string, device: string, hoursAgo: number) => ({ ...parseReport({ ...ok, kind, device }, NOW), at: at(hoursAgo) });
  it('counts different phones per kind, newest first, last 24 hours only, always unverified', () => {
    const list = [
      r('snow', 'device-aaaa', 1), r('snow', 'device-aaaa', 2), r('snow', 'device-bbbb', 3),
      r('blocked', 'device-cccc', 0.5), r('ice', 'device-dddd', 30),
    ];
    expect(summarise(list, NOW)).toEqual([
      { text: 'Road blocked', verified: false, count: 1, at: at(0.5), kind: 'blocked' },
      { text: 'Heavy snow on the road', verified: false, count: 2, at: at(1), kind: 'snow' },
    ]);
  });
  it('publicReport hides the device fingerprint', () => {
    const p = publicReport(parseReport(ok, NOW));
    expect(p).not.toHaveProperty('device');
    expect(p.verified).toBe(false);
    expect(p.label).toBe('Heavy snow on the road');
  });
  it('rate-limit windows are one hour long', () => {
    expect(hourWindow(NOW)).toBe('2026-12-17T12');
    expect(hourWindow(NOW + 59 * 60_000)).toBe('2026-12-17T12');
    expect(hourWindow(NOW + 60 * 60_000)).toBe('2026-12-17T13');
  });
});
