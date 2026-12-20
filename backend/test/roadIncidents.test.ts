import { describe, expect, it } from 'vitest';
import { KEY_ROUTES, closureReported, incidentsFromLegs } from '../src/sources/roadIncidents';
import { DISTRICTS } from '../src/lib/districts';

describe('road incidents', () => {
  it('has a main road for every district', () => {
    for (const d of DISTRICTS) expect(KEY_ROUTES[d.slug]?.length, d.slug).toBeGreaterThan(0);
  });
  it('reads incidents from route legs', () => {
    const got = incidentsFromLegs([{ VehicleLegDetails: { Incidents: [{ Type: 'RoadClosure', Severity: 'Critical', Description: 'Closed due to snow' }] } }, {}]);
    expect(got).toEqual([{ type: 'RoadClosure', severity: 'Critical', description: 'Closed due to snow', start: null, end: null }]);
  });
  it('spots a reported closure', () => {
    const rec = { fetched_at: 'x', source: 's', routes: [{ name: 'A', found: true, incidents: [{ type: 'Congestion', severity: null, description: null, start: null, end: null }] }, { name: 'B', found: true, incidents: [{ type: 'RoadClosure', severity: null, description: null, start: null, end: null }] }] };
    expect(closureReported(rec)?.name).toBe('B');
    expect(closureReported({ ...rec, routes: [rec.routes[0]] })).toBeNull();
  });
});
