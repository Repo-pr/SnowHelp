import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { WeatherWarnings } from './WeatherWarnings';
import { SnowFromSpace, daysAgo, gibsUrl } from './SnowFromSpace';

const W = {
  id: 'IN-1', event: 'Snowfall', headline: 'Moderate snowfall likely', severity: 'Moderate', sender: 'India Meteorological Department',
  effective: '2026-12-19T08:30:00+05:30', expires: '2026-12-20T08:30:00+05:30', area: 'Lahul and Spiti', url: 'https://sachet.ndma.gov.in/x',
};

describe('Official weather warnings card', () => {
  it('names the sender and links the original alert', () => {
    const html = renderToString(<WeatherWarnings data={{ fetched_at: '2026-12-19T11:00:00+05:30', source: 'NDMA SACHET', items: [W] }} district="Lahaul-Spiti" />);
    expect(html).toContain('Snowfall');
    expect(html).toContain('India Meteorological Department');
    expect(html).toContain('href="https://sachet.ndma.gov.in/x"');
    expect(html).toContain('Moderate'); // severity is a word, not only a colour
    expect(html).toContain('do not change the');
  });
  it('says plainly when none are in force, or not checked yet', () => {
    expect(renderToString(<WeatherWarnings data={{ fetched_at: '2026-12-19T11:00:00+05:30', source: 's', items: [] }} district="Leh" />).replace(/<!-- -->/g, '')).toContain('No official weather warning for Leh in the latest alerts');
    expect(renderToString(<WeatherWarnings data={null} district="Leh" />)).toContain('Not checked yet');
    expect(renderToString(<WeatherWarnings data={undefined} district="Leh" />)).toBe('');
  });
});

describe('Snow from space (NASA GIBS)', () => {
  it('builds a WMS 1.1.1 GetMap URL centred on the point', () => {
    const u = new URL(gibsUrl('MODIS_Terra_CorrectedReflectance_TrueColor', '2026-12-18', 32.5716, 77.032, false));
    expect(u.origin + u.pathname).toBe('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi');
    expect(u.searchParams.get('VERSION')).toBe('1.1.1');
    expect(u.searchParams.get('TIME')).toBe('2026-12-18');
    const [w, s, e, n] = u.searchParams.get('BBOX')!.split(',').map(Number);
    expect((w + e) / 2).toBeCloseTo(77.032, 3);
    expect((s + n) / 2).toBeCloseTo(32.5716, 3);
    expect(u.searchParams.get('TRANSPARENT')).toBeNull();
    expect(new URL(gibsUrl('MODIS_Terra_NDSI_Snow_Cover', '2026-12-18', 32.5, 77, true)).searchParams.get('FORMAT')).toBe('image/png');
  });
  it('steps back whole UTC days', () => {
    expect(daysAgo(1, new Date('2026-12-19T02:00:00Z'))).toBe('2026-12-18');
  });
  it('asks for internet when offline', () => {
    expect(renderToString(<SnowFromSpace lat={32.5} lon={77} place="Keylong" online={false} />)).toContain('Needs internet');
  });
});
