import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { bestWindow, hm } from './TripPlanner';
import { StartPoint } from './StartPoint';
import type { Slot } from '../types';

const slot = (h: number, verdict: Slot['verdict'], confidence: Slot['confidence']): Slot => ({
  start: `2026-12-20T${String(h).padStart(2, '0')}:00:00Z`, arrive: `2026-12-20T${String(h + 4).padStart(2, '0')}:00:00Z`, verdict, confidence, summary: '',
});

describe('when should I leave: start point and best time', () => {
  it('formats drive time as hours and minutes', () => {
    expect(hm(45)).toBe('45 min');
    expect(hm(120)).toBe('2 h');
    expect(hm(340)).toBe('5 h 40 min');
  });
  it('picks the earliest run of the best verdict and confidence', () => {
    const t = [slot(0, 'unknown', 'low'), slot(1, 'caution', 'medium'), slot(2, 'open', 'medium'), slot(3, 'open', 'high'), slot(4, 'open', 'high'), slot(5, 'caution', 'high')];
    const b = bestWindow(t)!;
    expect(b.index).toBe(3);
    expect(b.to.start).toBe(t[4].start);
    expect(bestWindow([])).toBeNull();
  });
  it('never suggests a night drive when daylight times exist', () => {
    // Leh: sunrise about 7:20 IST (01:50 UTC), sunset about 17:15 IST (11:45 UTC); 4 h drive
    const t = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => slot(h, 'caution', 'low'));
    const b = bestWindow(t, { lat: 34.15, lon: 77.58 })!;
    expect(b.daylight).toBe(true);
    expect(b.from.start).toBe(t[2].start);
    expect(Date.parse(b.to.start) - Date.parse(b.from.start)).toBeLessThanOrEqual(3 * 3_600_000);
  });
  it('never offers a check-locally slot as the best time', () => {
    const t = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => slot(h, 'unknown', 'low'));
    expect(bestWindow(t, { lat: 34.15, lon: 77.58 })).toBeNull();
  });
  it('uses the server\'s darkness flag when present', () => {
    const t = [0, 1, 2].map((h) => ({ ...slot(h, 'caution', 'low'), dark: h !== 1 }));
    expect(bestWindow(t, null)!.from.start).toBe(t[1].start);
  });
  it('offers my location and a town search', () => {
    const html = renderToString(<StartPoint value={null} onChange={() => {}} online />).replace(/<!-- -->/g, '');
    expect(html).toContain('Use my location');
    expect(html).toContain('search a town');
  });
  it('shows the chosen start', () => {
    const html = renderToString(<StartPoint value={{ name: 'Manali', lat: 32.2, lon: 77.2 }} onChange={() => {}} online />).replace(/<!-- -->/g, '');
    expect(html).toContain('Manali');
    expect(html).toContain('Change');
  });
});
