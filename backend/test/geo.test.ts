import { describe, expect, it } from 'vitest';
import { toDriveTime, toHits } from '../src/lib/geo';
import { parsePoint } from '../src/handlers/geo';

describe('starting point and drive time', () => {
  it('reads drive time from the route summary, in minutes and km', () => {
    expect(toDriveTime({ Summary: { Duration: 7260, Distance: 123456 } })).toMatchObject({ duration_min: 121, distance_km: 123.5 });
  });
  it('adds up legs when the route has no summary', () => {
    const leg = (d: number, m: number) => ({ VehicleLegDetails: { Summary: { Overview: { Duration: d, Distance: m } } } });
    expect(toDriveTime({ Legs: [leg(3600, 50000), leg(1800, 20000)] })).toMatchObject({ duration_min: 90, distance_km: 70 });
    expect(toDriveTime({ Legs: [] })).toBeNull();
    expect(toDriveTime(undefined)).toBeNull();
  });
  it('turns Amazon Location positions (lon, lat) into places', () => {
    const hits = toHits([{ Title: 'Manali', Address: { Label: 'Manali, Kullu, Himachal Pradesh, IND' }, Position: [77.18887, 32.23964] }, { Title: 'no position' }]);
    expect(hits).toEqual([{ name: 'Manali', label: 'Manali, Kullu, Himachal Pradesh, IND', lat: 32.23964, lon: 77.18887 }]);
  });
  it('checks lat,lon input', () => {
    expect(parsePoint('32.2,77.1')).toEqual({ lat: 32.2, lon: 77.1 });
    expect(parsePoint('91,77')).toBeNull();
    expect(parsePoint('abc')).toBeNull();
    expect(parsePoint(undefined)).toBeNull();
  });
});
