import { CalculateRoutesCommand, GeoRoutesClient } from '@aws-sdk/client-geo-routes';
import { GeocodeCommand, GeoPlacesClient } from '@aws-sdk/client-geo-places';

/**
 * Starting point and drive time for "When should I leave?" (Amazon Location Service).
 * - searchPlaces: a typed place name -> up to 5 places in India (Places Geocode)
 * - driveTime: car route from the user's start to the district's reference point (Routes CalculateRoutes)
 * Nothing is stored: results go straight back to the phone.
 */
export const ROUTE_SOURCE = 'Amazon Location Service Routes';
export const SEARCH_SOURCE = 'Amazon Location Service Places';

const routes = new GeoRoutesClient({});
const places = new GeoPlacesClient({});

export interface PlaceHit { name: string; label: string; lat: number; lon: number }

export function toHits(items: { Title?: string; Address?: { Label?: string }; Position?: number[] }[] | undefined): PlaceHit[] {
  return (items ?? [])
    .filter((i) => Array.isArray(i.Position) && i.Position.length === 2 && i.Title)
    .map((i) => ({ name: i.Title!, label: i.Address?.Label ?? i.Title!, lon: round(i.Position![0]), lat: round(i.Position![1]) }))
    .slice(0, 5);
}

export async function searchPlaces(q: string, bias?: { lat: number; lon: number }): Promise<PlaceHit[]> {
  const res = await places.send(new GeocodeCommand({
    QueryText: q,
    MaxResults: 5,
    Filter: { IncludeCountries: ['IND'] },
    ...(bias ? { BiasPosition: [bias.lon, bias.lat] } : {}),
  }));
  return toHits(res.ResultItems);
}

export interface DriveTime { duration_min: number; distance_km: number; source: string }

type RouteLike = { Summary?: { Distance?: number; Duration?: number }; Legs?: { VehicleLegDetails?: { Summary?: { Overview?: { Distance?: number; Duration?: number } } } }[] };

/** Seconds and metres from a route, from its summary or by adding up its legs. */
export function toDriveTime(route: RouteLike | undefined): DriveTime | null {
  if (!route) return null;
  let sec = route.Summary?.Duration;
  let m = route.Summary?.Distance;
  if (sec === undefined) {
    const legs = (route.Legs ?? []).map((l) => l.VehicleLegDetails?.Summary?.Overview);
    if (!legs.length || legs.some((l) => l?.Duration === undefined)) return null;
    sec = legs.reduce((a, l) => a + (l!.Duration ?? 0), 0);
    m = legs.reduce((a, l) => a + (l!.Distance ?? 0), 0);
  }
  return { duration_min: Math.max(1, Math.round(sec / 60)), distance_km: Math.round((m ?? 0) / 100) / 10, source: ROUTE_SOURCE };
}

export async function driveTime(from: { lat: number; lon: number }, to: { lat: number; lon: number }): Promise<DriveTime | null> {
  const res = await routes.send(new CalculateRoutesCommand({
    Origin: [from.lon, from.lat],
    Destination: [to.lon, to.lat],
    TravelMode: 'Car',
    LegAdditionalFeatures: ['Summary'],
    DepartNow: true,
  }));
  return toDriveTime(res.Routes?.[0] as RouteLike | undefined);
}

const round = (x: number) => Math.round(x * 1e5) / 1e5;
