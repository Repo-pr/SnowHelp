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
