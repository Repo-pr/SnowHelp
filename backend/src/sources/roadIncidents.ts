import { CalculateRoutesCommand, GeoRoutesClient } from '@aws-sdk/client-geo-routes';

/**
 * Live road incidents on each district's main road, from Amazon Location
 * Service Routes (traffic-incident data from HERE). This is NOT an official
 * government road report: it is commercial live traffic data. A reported
 * closure is shown and closes the verdict; "no incident reported" is shown
 * as exactly that and never makes a road "open".
 */
export const INCIDENT_SOURCE = 'Amazon Location Service Routes (live traffic incidents, HERE): not an official government report';

export interface KeyRoute { name: string; from: [number, number]; to: [number, number] } // [lat, lon]

/** Main winter road per district. Coordinates are the towns at each end. */
export const KEY_ROUTES: Record<string, KeyRoute[]> = {
  'lahaul-spiti': [{ name: 'Manali to Keylong (Atal Tunnel)', from: [32.2432, 77.1892], to: [32.5717, 77.0326] }],
  shimla: [{ name: 'Shimla to Narkanda', from: [31.1048, 77.1734], to: [31.256, 77.457] }],
  uttarkashi: [{ name: 'Uttarkashi to Harsil', from: [30.7268, 78.4354], to: [31.0386, 78.7417] }],
  chamoli: [{ name: 'Chamoli to Joshimath', from: [30.4013, 79.3245], to: [30.555, 79.565] }],
  ganderbal: [{ name: 'Srinagar to Sonamarg', from: [34.0837, 74.7973], to: [34.3017, 75.2925] }],
  leh: [{ name: 'Leh to Karu', from: [34.1526, 77.5771], to: [33.931, 77.776] }],
  mangan: [{ name: 'Mangan to Lachung', from: [27.5085, 88.5296], to: [27.6891, 88.7432] }],
  gangtok: [{ name: 'Gangtok to Tsomgo Lake', from: [27.3389, 88.6065], to: [27.3742, 88.763] }],
};

export interface RoadIncident { type: string; severity: string | null; description: string | null; start: string | null; end: string | null }
export interface RouteCheck { name: string; found: boolean; incidents: RoadIncident[] }
export interface RoadIncidentsRecord { fetched_at: string; source: string; routes: RouteCheck[] }

const client = new GeoRoutesClient({});

interface LegLike { VehicleLegDetails?: { Incidents?: { Type?: string; Severity?: string; Description?: string; StartTime?: string; EndTime?: string }[] } }

export function incidentsFromLegs(legs: LegLike[] | undefined): RoadIncident[] {
  const out: RoadIncident[] = [];
  for (const l of legs ?? []) {
    for (const i of l.VehicleLegDetails?.Incidents ?? []) {
      out.push({ type: i.Type ?? 'Other', severity: i.Severity ?? null, description: i.Description?.slice(0, 240) ?? null, start: i.StartTime ?? null, end: i.EndTime ?? null });
    }
  }
  return out;
}

export async function checkRoute(r: KeyRoute): Promise<RouteCheck> {
  const res = await client.send(new CalculateRoutesCommand({
    Origin: [r.from[1], r.from[0]],
    Destination: [r.to[1], r.to[0]],
    TravelMode: 'Car',
    LegAdditionalFeatures: ['Incidents', 'Summary'],
    DepartNow: true,
  }));
  const route = res.Routes?.[0];
  if (!route) return { name: r.name, found: false, incidents: [] };
  return { name: r.name, found: true, incidents: incidentsFromLegs(route.Legs as LegLike[] | undefined) };
}

export async function fetchRoadIncidents(slug: string, nowIso: string): Promise<RoadIncidentsRecord | null> {
  const routes = KEY_ROUTES[slug];
  if (!routes?.length) return null;
  const checks: RouteCheck[] = [];
  for (const r of routes) checks.push(await checkRoute(r));
  return { fetched_at: nowIso, source: INCIDENT_SOURCE, routes: checks };
}

/** True when any checked road has a closure reported */
export function closureReported(rec: RoadIncidentsRecord | null | undefined): RouteCheck | null {
  return rec?.routes.find((r) => r.incidents.some((i) => i.type === 'RoadClosure')) ?? null;
}
