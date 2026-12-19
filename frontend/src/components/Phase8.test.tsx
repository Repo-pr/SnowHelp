import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { WeatherWarnings } from './WeatherWarnings';
import { STACKS, SnowFromSpace, daysAgo, emptyShare, gibsUrl } from './SnowFromSpace';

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
  it('builds one transparent WMS picture of a satellite stack, centred on the point', () => {
    const u = new URL(gibsUrl(STACKS.photo[0], '2026-12-18', 32.5716, 77.032));
    expect(u.origin + u.pathname).toBe('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi');
    expect(u.searchParams.get('VERSION')).toBe('1.1.1');
    expect(u.searchParams.get('TIME')).toBe('2026-12-18');
    expect(u.searchParams.get('FORMAT')).toBe('image/png');
    expect(u.searchParams.get('TRANSPARENT')).toBe('TRUE');
    expect(u.searchParams.get('LAYERS')!.split(',')).toContain('VIIRS_NOAA20_CorrectedReflectance_TrueColor');
    const [w, s, e, n] = u.searchParams.get('BBOX')!.split(',').map(Number);
    expect((w + e) / 2).toBeCloseTo(77.032, 3);
    expect((s + n) / 2).toBeCloseTo(32.5716, 3);
  });
  it('has smaller fallback stacks, and a snow view in the 7-2-1 bands', () => {
    expect(STACKS.photo.length).toBeGreaterThan(1);
    expect(STACKS.photo.at(-1)!.length).toBe(1);
    expect(STACKS.snow[0].join()).toContain('Bands721');
  });
  it('treats transparent or black pixels as no picture', () => {
    const px = (r: number, g: number, b: number, a: number) => [r, g, b, a];
    const img = new Uint8ClampedArray([...px(0, 0, 0, 255), ...px(10, 10, 0, 255), ...px(200, 200, 200, 0), ...px(120, 140, 160, 255)]);
    expect(emptyShare(img)).toBe(0.75);
  });
  it('steps back whole UTC days', () => {
    expect(daysAgo(1, new Date('2026-12-19T02:00:00Z'))).toBe('2026-12-18');
  });
  it('asks for internet when offline', () => {
    expect(renderToString(<SnowFromSpace lat={32.5} lon={77} place="Keylong" online={false} />)).toContain('Needs internet');
  });
});
